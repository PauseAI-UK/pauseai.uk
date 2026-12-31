import { staffHref } from "@/lib/staff-links";
import { expect, it } from "vitest";
import { migrate } from "@/scripts/db-migrate.mjs";
import {
  addRows,
  addTestLetter,
  addTestMp,
  describeWithDatabase,
  useDatabaseUpTo,
  useTestDatabase,
} from "@/tests/database";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { query } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { addFormEntry } from "./form-entries.server";
import { getSupporter, linkSupporters } from "./records.server";
import { phoneNumber } from "@/lib/phone";

/** Every row each supporter view gives, in a fixed order, to compare before and after a migration. */
async function views() {
  return {
    identity: await query(
      "SELECT supporter_id::int AS id, source, email, name, seen_at FROM supporter_identity ORDER BY 1, 5, 2, 3",
    ),
    activity: await query(
      `SELECT supporter_id::int AS id, source, at, kind, title, detail, href, status FROM supporter_activity
       ORDER BY 1, 3, 4, 2, 5`,
    ),
    contact: await query(
      `SELECT supporter_id::int AS id, source, at, phone, postcode, latitude, longitude, city FROM supporter_contact
       ORDER BY 1, 3, 2, 5`,
    ),
    summary: await query(
      `SELECT id::int AS id, name, emails, phone, postcode, sources, luma_contact, first_seen_at, last_active_at,
         events, letters, member FROM supporters_summary ORDER BY 1`,
    ),
    // Every supporter's, through their IDs as an array: the planner takes the table itself, never analysed, for
    // hundreds of rows, and prices the view's lookup for each over JIT's threshold.
    firstSeen: await query(
      `SELECT supporter_id::int AS id, first_seen_at FROM supporter_first_seen
       WHERE supporter_id = ANY(ARRAY(SELECT id FROM supporters)) ORDER BY 1`,
    ),
    place: await query("SELECT supporter_id::int AS id, place, basis, given, at FROM supporter_place ORDER BY 1"),
    permissions: await query("SELECT topic, address, send, reason, at, source FROM email_permissions ORDER BY 1, 2"),
  };
}

type Row = Record<string, unknown>;

/**
 * A view's rows as the migrations should leave them: a letter's source is its form, and an opt-out from the
 * calendar's emails is from events. Supporter 2 is Wendy, who wrote through the old form before it had a consent
 * box, which is a form of its own.
 */
const renamed = (rows: Row[]): Row[] =>
  rows.map((row) => ({
    ...row,
    ...(row.source === "letter" && { source: row.id === 2 ? "web-form-before-box" : "email-your-mp" }),
    ...(row.source === "web-form" && { source: "web-form-before-box" }),
    ...(row.title === "luma-calendar" && { title: "events" }),
    ...(Array.isArray(row.sources) && {
      sources: (row.sources as string[])
        .map((s) => ({ letter: "email-your-mp", "web-form": "web-form-before-box" })[s] ?? s)
        .sort(),
    }),
  }));

describeWithDatabase("migration 0043_form_entries", () => {
  const db = useDatabaseUpTo("0042");

  it("makes each letter's sender a form entry, links the supporter to it, and every view says what it said", async () => {
    const [{ id: mp }] = await query<{ id: number }>(
      `INSERT INTO notable_people (kind, name, salutation, email) VALUES ('politician', 'Polly Placeholder', 'Ms Placeholder', 'polly@example.org')
       RETURNING id::int AS id`,
    );
    await query("INSERT INTO politicians (id, house, constituency) VALUES ($1, 'commons', 'Westminster')", [mp]);
    // Jane wrote twice through the site, agreeing then not; Wendy once through the old form, which asked for
    // no address and here no postcode; Sam's letter was never linked, as if the matcher hadn't run.
    const letter = async (
      created: string,
      sender: [name: string, email: string, address: string, postcode: string, consent: boolean],
      web?: string,
    ) => {
      const [{ id }] = await query<{ id: number }>(
        `INSERT INTO letters (kind, notable_person_id, status, created_at, sent_at, replied_at)
         VALUES ('supporter', $1, 'sent', $2, $2, CASE WHEN $3 THEN $2::timestamptz + interval '2 days' END)
         RETURNING id::int AS id`,
        [mp, created, sender[0] === "Jane Smith"],
      );
      await query(
        `INSERT INTO supporter_letters (id, campaign, sender_name, sender_email, sender_address, sender_postcode,
           contact_consent, subject, reply_hash, airtable_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'A letter', $8, $9)`,
        [id, web ? "pauseai-info-deepmind" : "regulate-letter-pm", ...sender, web ? null : `reply-${id}`, web ?? null],
      );
      return id;
    };
    const wendy = await letter("2025-07-20T09:00:00Z", ["Wendy Webform", "wendy@example.com", "", "", false], "recWeb");
    const jane1 = await letter("2026-10-01T10:00:00Z", [
      "Jane Smith",
      " Jane@Example.com ",
      "1 High St",
      "SW1A 1AA",
      true,
    ]);
    const jane2 = await letter("2026-10-05T10:00:00Z", ["Jane", "jane@example.com", "2 High St", "SW1A 2AA", false]);
    const sam = await letter("2026-10-06T10:00:00Z", ["Sam", "sam@example.com", "3 High St", "M1 1AE", true]);
    // Jane is on Luma too, has unsubscribed from the calendar, and her first postcode has a place.
    await query(
      `INSERT INTO luma_events (id, name, url, start_at, access, city, latitude, longitude)
       VALUES ('evt-1', 'A meetup', 'meetup', '2026-09-20T18:00:00Z', 'manage', 'Leeds', 53.8, -1.55)`,
    );
    await query(
      "INSERT INTO luma_people (user_id, email, name, contact_since) VALUES ('usr-1', 'jane@example.com', 'Jane L', '2026-09-01T00:00:00Z')",
    );
    await query(
      `INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at, phone)
       VALUES ('gst-1', 'evt-1', 'usr-1', 'approved', '2026-09-10T00:00:00Z', '+447700900001')`,
    );
    await query(
      `INSERT INTO opt_outs (address, list, source, source_ref, unsubscribed_at)
       VALUES ('jane@example.com', 'luma-calendar', 'luma-webhook', 'w1', '2026-10-02T00:00:00Z')`,
    );
    await query(
      "INSERT INTO postcode_places (postcode, latitude, longitude, place, country) VALUES ('SW1A2AA', 51.5, -0.13, 'Westminster', 'England')",
    );
    await query("INSERT INTO supporters (first_seen_at) VALUES ('2026-08-01'), ('2025-07-20T09:00:00Z')");
    await query(
      `INSERT INTO supporter_links (supporter_id, luma_user_id, letter_id, member_id, matched_by, matched_value) VALUES
         (1, 'usr-1', NULL, NULL, 'email', 'jane@example.com'),
         (1, NULL, $1, NULL, 'email', 'jane@example.com'),
         (1, NULL, $2, NULL, 'email', 'jane@example.com'),
         (2, NULL, $3, NULL, 'email', 'wendy@example.com')`,
      [jane1, jane2, wendy],
    );
    const before = await views();
    // Something to compare: each view has rows from the letters.
    expect(before.identity.filter((row) => row.source === "letter")).toHaveLength(2);
    expect(before.identity.filter((row) => row.source === "web-form")).toHaveLength(1);
    expect(before.permissions.filter((row) => row.topic === "events-and-ways-to-help")).toHaveLength(3);

    expect(migrate(db.url, { appliedUpTo: "0042" })).toContain("0043_form_entries");

    // An entry per letter, with the letter's ID and date, its sender as given, blanks as nothing. Wendy's, from
    // before the old form had a box, is that form's, where writing is the yes.
    expect(
      await query(
        `SELECT id::int AS id, form, created_at, name, email, phone, address_first_line AS "addressFirstLine", city, postcode, contact_consent, utm_source
         FROM form_entries ORDER BY id`,
      ),
    ).toEqual([
      {
        id: wendy,
        form: "web-form-before-box",
        created_at: new Date("2025-07-20T09:00:00Z"),
        name: "Wendy Webform",
        email: "wendy@example.com",
        phone: null,
        addressFirstLine: null,
        city: null,
        postcode: null,
        contact_consent: true,
        utm_source: null,
      },
      {
        id: jane1,
        form: "email-your-mp",
        created_at: new Date("2026-10-01T10:00:00Z"),
        name: "Jane Smith",
        email: " Jane@Example.com ",
        phone: null,
        addressFirstLine: "1 High St",
        city: null,
        postcode: "SW1A 1AA",
        contact_consent: true,
        utm_source: null,
      },
      expect.objectContaining({ id: jane2, form: "email-your-mp", email: "jane@example.com", contact_consent: false }),
      expect.objectContaining({ id: sam, form: "email-your-mp", addressFirstLine: "3 High St", postcode: "M1 1AE" }),
    ]);
    expect(
      await query("SELECT id::int AS id, entry_id::int AS entry FROM letters_from_supporters ORDER BY id"),
    ).toEqual([wendy, jane1, jane2, sam].map((id) => ({ id, entry: id })));
    // The sender's columns, and the links' letter column, are gone.
    expect(
      await query(
        `SELECT table_name, column_name FROM information_schema.columns
         WHERE (table_name = 'letters_from_supporters' AND (column_name LIKE 'sender_%' OR column_name = 'contact_consent'))
            OR (table_name = 'supporter_links' AND column_name = 'letter_id')`,
      ),
    ).toEqual([]);
    expect(
      await query(
        `SELECT supporter_id::int AS supporter, luma_user_id AS luma, form_entry_id::int AS entry
         FROM supporter_links ORDER BY id`,
      ),
    ).toEqual([
      { supporter: 1, luma: "usr-1", entry: null },
      { supporter: 1, luma: null, entry: jane1 },
      { supporter: 1, luma: null, entry: jane2 },
      { supporter: 2, luma: null, entry: wendy },
    ]);

    // Every view says what it did, with each letter's source as its form, in history and contact details as in
    // identity. Wendy's
    // blank postcode was a postcode of '' before; now there's none.
    const after = await views();
    const blankPostcode = (rows: Row[]) => rows.map((row) => (row.postcode === "" ? { ...row, postcode: null } : row));
    expect(after.identity).toEqual(renamed(before.identity));
    // Every migration since runs too, so a letter's politician is at their page's address in the staff site's tree.
    const inTree = (rows: Row[]) =>
      rows.map((row) =>
        typeof row.href === "string"
          ? { ...row, href: row.href.replace(/^\/staff\/politicians\//, `${staffHref.politicians}/`) }
          : row,
      );
    expect(after.activity).toEqual(inTree(renamed(before.activity)));
    expect(after.contact).toEqual(blankPostcode(renamed(before.contact)));
    expect(after.summary).toEqual(blankPostcode(renamed(before.summary)));
    expect(after.firstSeen).toEqual(before.firstSeen);
    expect(after.place).toEqual(before.place);
    // Permissions are by address, not supporter, so each letter's box is found by its address, as its form, as
    // the later migrations' consents have it: Jane ticked the box on her first letter, not her second, which
    // doesn't undo it, and unsubscribed from the calendar; Wendy wrote before the form had a box; Sam ticked it.
    expect(before.permissions.length).toBeGreaterThan(0);
    expect(after.permissions).toEqual([
      {
        topic: "events",
        address: "jane@example.com",
        send: "no",
        reason: "unsubscribed",
        at: new Date("2026-10-02T00:00:00Z"),
        source: "luma-webhook",
      },
      {
        topic: "newsletter",
        address: "jane@example.com",
        send: "yes",
        reason: "asked",
        at: new Date("2026-10-01T10:00:00Z"),
        source: "email-your-mp",
      },
      {
        topic: "newsletter",
        address: "sam@example.com",
        send: "yes",
        reason: "asked",
        at: new Date("2026-10-06T10:00:00Z"),
        source: "email-your-mp",
      },
      {
        topic: "newsletter",
        address: "wendy@example.com",
        send: "yes",
        reason: "asked",
        at: new Date("2025-07-20T09:00:00Z"),
        source: "web-form-before-box",
      },
    ]);

    // Sam's entry is linked the next time the matcher runs, and nobody else is linked twice.
    expect(await linkSupporters()).toEqual({ supportersAdded: 1, linked: 1 });
    expect(
      await query("SELECT supporter_id::int AS supporter FROM supporter_links WHERE form_entry_id = $1", [sam]),
    ).toEqual([{ supporter: 3 }]);

    // A new entry gets an ID after the letters', and an entry can't be deleted from under its letter.
    const [{ id: next }] = await query<{ id: number }>(
      `INSERT INTO form_entries (form, name, email, contact_consent) VALUES ('web-form', 'New', 'new@example.com', true)
       RETURNING id::int AS id`,
    );
    expect(next).toBeGreaterThan(sam);
    await expect(query("DELETE FROM form_entries WHERE id = $1", [jane1])).rejects.toThrow(/foreign key/);
    // An entry without a letter is a line of its own in the history, as its form.
    await linkSupporters();
    expect(await query("SELECT source, kind, title FROM supporter_activity WHERE kind = 'form-entry'")).toEqual([
      { source: "web-form", kind: "form-entry", title: "web-form" },
    ]);
  });
});

describeWithDatabase("migration 0044_form_entry_luma", () => {
  const db = useDatabaseUpTo("0043");

  it("takes the march's entries, with what Luma said, as a line of the history; a letter's entry is still its letter", async () => {
    const [{ id: mp }] = await query<{ id: number }>(
      `INSERT INTO notable_people (kind, name) VALUES ('politician', 'Polly Placeholder') RETURNING id::int AS id`,
    );
    await query("INSERT INTO politicians (id, house) VALUES ($1, 'commons')", [mp]);
    await query(
      `INSERT INTO form_entries (id, form, created_at, name, email, contact_consent) OVERRIDING SYSTEM VALUE
       VALUES (1, 'email-your-mp', '2026-10-01', 'Jane', 'jane@example.com', true)`,
    );
    await query(
      `INSERT INTO letters (id, kind, notable_person_id, status, created_at) OVERRIDING SYSTEM VALUE
       VALUES (1, 'supporter', $1, 'sent', '2026-10-01')`,
      [mp],
    );
    await query(
      "INSERT INTO supporter_letters (id, entry_id, campaign, subject, reply_hash) VALUES (1, 1, 'regulate-letter-pm', 'S', 'r1')",
    );
    await expect(
      query(
        "INSERT INTO form_entries (form, name, email, contact_consent) VALUES ('march-2026-11', 'Sam', 'sam@example.com', true)",
      ),
    ).rejects.toThrow(/form_entries_form_check/);

    expect(migrate(db.url, { appliedUpTo: "0043" })).toContain("0044_form_entry_luma");

    const [{ id: sam }] = await query<{ id: number }>(
      `INSERT INTO form_entries (form, created_at, name, email, contact_consent, utm_source)
       VALUES ('march-2026-11', '2026-10-20', 'Sam', 'sam@example.com', true, 'nl') RETURNING id::int AS id`,
    );
    await query("INSERT INTO form_entry_luma (entry_id, event_id, status) VALUES ($1, 'evt-march', 'skipped')", [sam]);
    await query(
      "INSERT INTO form_entries (form, name, email, contact_consent) VALUES ('march-2026-11', 'Ali', 'ali@example.com', false)",
    );
    await linkSupporters();
    expect(
      await query("SELECT source, kind, title, detail, status, luma FROM supporter_activity ORDER BY at, kind"),
    ).toEqual([
      {
        source: "email-your-mp",
        kind: "letter",
        title: "regulate-letter-pm",
        detail: "Polly Placeholder",
        status: "sent",
        luma: null,
      },
      {
        source: "march-2026-11",
        kind: "form-entry",
        title: "march-2026-11",
        detail: "nl",
        status: null,
        luma: [{ eventId: "evt-march", event: "evt-march", status: "skipped" }],
      },
      { source: "march-2026-11", kind: "form-entry", title: "march-2026-11", detail: null, status: null, luma: null },
    ]);
    await expect(
      query("INSERT INTO form_entry_luma (entry_id, event_id, status) VALUES ($1, 'evt-march', 'maybe')", [sam]),
    ).rejects.toThrow();
    // What Luma said goes with its entry.
    await query("DELETE FROM form_entries WHERE id = $1", [sam]);
    expect(await query("SELECT * FROM form_entry_luma")).toEqual([]);
  });
});

describeWithDatabase("migration 0175_forms", () => {
  const db = useDatabaseUpTo("0174");

  /**
   * Every consent answer, with a letter from before pauseai.info's form had a box under the form it was kept as,
   * and London's 2027 march under the name its sign-ups are moved to.
   */
  const answers = () =>
    query(
      `SELECT address, way, topic, kind, send, reason, at,
         replace(replace(source, 'web-form-before-box', 'web-form'), 'march-2027-04', 'march-freeze') AS source
       FROM consent_answers ORDER BY 1, 2, 3, 4, 5, 6, 7, 8`,
    );

  it("gives each entry the consent answers its form's name gave it, from its form's row", async () => {
    // Each form the rules named, a yes and a no, with an email, a number or both, before and after pauseai.info's
    // form got its box: but as the forms are, so no number on the two letter forms, and a WhatsApp member a yes
    // with a number alone.
    await query(
      `INSERT INTO form_entries (form, created_at, name, email, phone, contact_consent)
       SELECT f, d::timestamptz, 'X', CASE WHEN e THEN f || '-' || row_number() OVER () || '@example.com' END,
         CASE WHEN p THEN '+4477009' || lpad((row_number() OVER ())::text, 5, '0') END, c
       FROM unnest(ARRAY['email-your-mp', 'web-form', 'march-2026-11', 'march-2027-04', 'paper-signup',
           'whatsapp-community', 'whatsapp-join']) f,
         unnest(ARRAY['2026-09-01', '2026-11-01']) d, unnest(ARRAY[true, false]) e, unnest(ARRAY[true, false]) p,
         unnest(ARRAY[true, false]) c
       WHERE (e OR (p AND f = 'whatsapp-join')) AND NOT (f IN ('email-your-mp', 'web-form') AND p)
         AND f <> 'whatsapp-community'`,
    );
    // A WhatsApp member in two uploads, and one who had stopped our texts before the upload: a stop always wins.
    await query(
      `INSERT INTO form_entries (form, created_at, name, phone, contact_consent) VALUES
         ('whatsapp-community', '2026-11-16', 'Jane', '+447700900901', true),
         ('whatsapp-community', '2026-11-20', 'Jane', '+447700900901', true),
         ('whatsapp-community', '2026-11-16', 'Sam', '+447700900902', true)`,
    );
    await query(
      `INSERT INTO opt_outs (address, list, source, source_ref, unsubscribed_at, way)
       VALUES ('+447700900902', 'newsletter', 'whatsapp', 'stop-1', '2026-01-01', 'text')`,
    );
    const before = await answers();
    // Each kind of answer a form gave is among them: a yes had a reason by its form, which is the one reason now.
    const yeses = ["signed-up", "wrote", "joined-whatsapp"];
    expect(new Set(before.map((row) => row.reason))).toEqual(
      new Set(["asked", "declined", ...yeses, "gave-number", "unsubscribed"]),
    );

    expect(migrate(db.url, { appliedUpTo: "0174" })).toContain("0175_forms");

    expect(await answers()).toEqual(
      before.map((row) => (yeses.includes(row.reason as string) ? { ...row, reason: "asked" } : row)),
    );
    // The letters from before the box are a form of their own, and a yes; one that had a tick all the same stays.
    expect(
      await query(
        `SELECT form, contact_consent AS yes, count(*)::int AS entries FROM form_entries
         WHERE form LIKE 'web-form%' GROUP BY 1, 2 ORDER BY 1, 2`,
      ),
    ).toEqual([
      { form: "web-form", yes: false, entries: 1 },
      { form: "web-form", yes: true, entries: 2 },
      { form: "web-form-before-box", yes: true, entries: 1 },
    ]);
  });

  it("takes an entry for a form with a row, with an email or a number, and no other", async () => {
    await expect(
      query(
        "INSERT INTO form_entries (form, name, email, contact_consent) VALUES ('no-such-form', 'X', 'x@example.com', true)",
      ),
    ).rejects.toThrow(/form_entries_form_fkey/);
    await expect(
      query("INSERT INTO form_entries (form, name, contact_consent) VALUES ('march-freeze', 'X', true)"),
    ).rejects.toThrow(/form_entries_email_check/);
    // A form whose yes covers nothing: its entries give no answer, for a yes or a no, and a number on it with no
    // email is kept.
    await query("INSERT INTO forms (form, yes_email, yes_text) VALUES ('asks-nothing', false, false)");
    await query(
      `INSERT INTO form_entries (form, name, email, phone, contact_consent) VALUES
         ('asks-nothing', 'X', 'nothing@example.com', '+447700900903', true),
         ('asks-nothing', 'X', NULL, '+447700900904', false)`,
    );
    expect(await query("SELECT 1 FROM consent_answers WHERE source = 'asks-nothing'")).toEqual([]);
  });
});

describeWithDatabase("migrations 0187_address_first_line and 0188_form_entries_address_gone", () => {
  const db = useDatabaseUpTo("0186");

  it("keep each entry's first line under its new name, and the old column goes", async () => {
    await query(
      `INSERT INTO form_entries (form, name, email, address, postcode, contact_consent) VALUES
         ('email-your-mp', 'Jane Smith', 'jane@example.com', '1 High St', 'SW1A 1AA', true),
         ('march-2026-11', 'Sam Jones', 'sam@example.com', NULL, NULL, true)`,
    );
    const applied = migrate(db.url, { appliedUpTo: "0186" });
    expect(applied).toContain("0187_address_first_line");
    expect(applied).toContain("0188_form_entries_address_gone");
    expect(
      await query(`SELECT name, address_first_line AS "addressFirstLine" FROM form_entries ORDER BY name`),
    ).toEqual([
      { name: "Jane Smith", addressFirstLine: "1 High St" },
      { name: "Sam Jones", addressFirstLine: null },
    ]);
    expect(
      await query(
        `SELECT column_name AS "column" FROM information_schema.columns
         WHERE table_name = 'form_entries' AND column_name LIKE 'address%'`,
      ),
    ).toEqual([{ column: "address_first_line" }]);
  });
});

describeWithDatabase("migrations 0227_march_freeze_moved and 0228_supporters_list_refreshed", () => {
  const db = useDatabaseUpTo("0226");

  it("moves each organisation's sign-ups to march-freeze, with what each person agreed to unchanged", async () => {
    const add = (form: string) =>
      query(
        `INSERT INTO form_entries (form, name, email, phone, contact_consent) VALUES
           ($1, 'Jane Smith', 'jane@example.com', '+447700900001', true),
           ($1, 'Sam Jones', 'sam@example.com', '+447700900002', false)`,
        [form],
      );
    const answers = () =>
      query(
        "SELECT address, way, topic, send, reason, at FROM consent_answers ORDER BY address, way, topic, send, reason, at",
      );
    const forms = () => query("SELECT DISTINCT form FROM form_entries ORDER BY form");
    await add("march-2027-04");
    await add("march-2026-11");
    await inOrganisation(ALLIANCE_ORGANISATION, () => add("march-2027-02"));
    // The list as an import leaves it, with the forms' names in it.
    const listed = () => query("SELECT DISTINCT unnest(sources) AS form FROM supporters_list ORDER BY form");
    await linkSupporters();
    await query("SELECT refresh_supporters_list()");
    expect(await listed()).toEqual([{ form: "march-2026-11" }, { form: "march-2027-04" }]);
    const before = [await answers(), await inOrganisation(ALLIANCE_ORGANISATION, answers)];
    for (const one of before) expect(one).not.toEqual([]);
    expect(before[0]).not.toEqual(before[1]);

    const applied = migrate(db.url, { appliedUpTo: "0226" });
    expect(applied).toContain("0227_march_freeze_moved");
    expect(applied).toContain("0228_supporters_list_refreshed");

    expect([await answers(), await inOrganisation(ALLIANCE_ORGANISATION, answers)]).toEqual(before);
    expect(await forms()).toEqual([{ form: "march-2026-11" }, { form: "march-freeze" }]);
    expect(await inOrganisation(ALLIANCE_ORGANISATION, forms)).toEqual([{ form: "march-freeze" }]);
    expect(await listed()).toEqual([{ form: "march-2026-11" }, { form: "march-freeze" }]);
  });
});

describeWithDatabase("addFormEntry", () => {
  useTestDatabase();

  it("keeps an entry, links its supporter to the one with that email, and keeps what Luma said only if it was asked", async () => {
    await addTestLetter({ politicianId: await addTestMp(), senderEmail: "jane@example.com" });
    await linkSupporters();
    const entry = {
      name: "Jane",
      email: "Jane@Example.com",
      phone: phoneNumber("07700 900000", "GB"),
      city: "Leeds",
      postcode: "LS1 1AA",
      consent: true,
      utmSource: null,
    };
    const id = await addFormEntry("march-2026-11", entry);
    expect(await query("SELECT * FROM form_entry_luma")).toEqual([]);
    expect(
      await query(`SELECT DISTINCT k.supporter_id::int AS id FROM supporter_links k WHERE k.form_entry_id IS NOT NULL`),
    ).toHaveLength(1);
    expect(await query("SELECT form, email, phone FROM form_entries WHERE id = $1", [id])).toEqual([
      { form: "march-2026-11", email: "Jane@Example.com", phone: "+447700900000" },
    ]);
    await addFormEntry("march-2026-11", entry, [{ eventId: "evt-march", status: "added" }]);
    expect(await query("SELECT event_id, status FROM form_entry_luma")).toEqual([
      { event_id: "evt-march", status: "added" },
    ]);
  });

  it("keeps the city someone picked from the list, by its id and its name, with where it is kept once, and none for a form that asks for none", async () => {
    const entry = {
      name: "Lena Meyer",
      email: "lena.meyer@example.com",
      phone: null,
      city: "Berlin",
      postcode: null,
      consent: true,
      utmSource: null,
    };
    const berlin = {
      id: 2950159,
      name: "Berlin",
      plain: null,
      english: null,
      region: "State of Berlin",
      country: "DE",
      latitude: 52.52437,
      longitude: 13.41053,
      population: 3426354,
    };
    const picked = await addFormEntry("march-2026-11", { ...entry, picked: berlin });
    // Someone else picks it too, and one types a town, which is no city of the list's.
    const again = await addFormEntry("march-2026-11", { ...entry, email: "max.braun@example.com", picked: berlin });
    const typed = await addFormEntry("march-2026-11", { ...entry, email: "sam@example.com" });
    expect(await query("SELECT id::int AS id, city, geonames_id FROM form_entries ORDER BY id")).toEqual([
      { id: picked, city: "Berlin", geonames_id: 2950159 },
      { id: again, city: "Berlin", geonames_id: 2950159 },
      { id: typed, city: "Berlin", geonames_id: null },
    ]);
    expect(await query("SELECT geonames_id, name, country, latitude, longitude FROM city_places")).toEqual([
      { geonames_id: 2950159, name: "Berlin", country: "DE", latitude: 52.52437, longitude: 13.41053 },
    ]);
    // Each who picked it is placed by it, and the one who typed its name isn't, as a name alone is looked up.
    expect(
      await query(
        `SELECT l.matched_value AS email, p.place, p.region, p.basis, p.given, p.latitude FROM supporter_place p
         JOIN supporter_links l ON l.supporter_id = p.supporter_id ORDER BY 1`,
      ),
    ).toEqual([
      {
        email: "lena.meyer@example.com",
        place: "Berlin",
        region: null,
        basis: "city",
        given: "Berlin",
        latitude: 52.52437,
      },
      {
        email: "max.braun@example.com",
        place: "Berlin",
        region: null,
        basis: "city",
        given: "Berlin",
        latitude: 52.52437,
      },
    ]);
  });

  it("keeps what Luma said for each event an entry registered them on, as one line of their history", async () => {
    await addRows(
      "luma_events",
      { id: "evt-sunday", name: "PauseCon Sunday", url: "sun", start_at: "2027-02-28" },
      { id: "evt-saturday", name: "PauseCon Saturday", url: "sat", start_at: "2027-02-27" },
    );
    const entry = {
      name: "Jane Smith",
      email: "jane.smith@example.com",
      phone: null,
      city: null,
      postcode: null,
      consent: false,
      utmSource: null,
    };
    await addFormEntry("march-2026-11", entry, [
      { eventId: "evt-sunday", status: "added" },
      { eventId: "evt-saturday", status: "skipped" },
      { eventId: "evt-not-copied-yet", status: "failed" },
    ]);
    expect(await query("SELECT kind, luma FROM supporter_activity")).toEqual([
      {
        kind: "form-entry",
        luma: [
          { eventId: "evt-saturday", event: "PauseCon Saturday", status: "skipped" },
          { eventId: "evt-sunday", event: "PauseCon Sunday", status: "added" },
          { eventId: "evt-not-copied-yet", event: "evt-not-copied-yet", status: "failed" },
        ],
      },
    ]);
  });

  it("says on their page which event each march sign-up was for, even two at the same moment, and none for one with no event", async () => {
    const entry = {
      name: "Jane Smith",
      email: "jane.smith@example.com",
      phone: null,
      city: null,
      postcode: null,
      consent: false,
      utmSource: null,
    };
    await addFormEntry("march-2026-11", entry, [{ eventId: "evt-first-city", status: "added" }]);
    await addFormEntry("march-2026-11", entry, [{ eventId: "evt-second-city", status: "failed" }]);
    await addFormEntry("web-form", entry);
    await query("UPDATE form_entries SET created_at = '2026-12-30T10:26:00Z'");
    await linkSupporters();
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM supporters");
    const { activity } = (await getSupporter(id))!;
    expect(activity.map((a) => a.luma?.map((l) => l.eventId) ?? null)).toEqual([
      ["evt-first-city"],
      ["evt-second-city"],
      null,
    ]);
  });
});

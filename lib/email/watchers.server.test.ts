import { expect, it } from "vitest";
import { migrate } from "@/scripts/db-migrate.mjs";
import {
  addRow,
  addStaff,
  describeWithDatabase,
  MAKES_DATABASES,
  useDatabaseUpTo,
  useTestDatabase,
} from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { changeWatching, stopWatching, watch, watchersOf, watchersOfAny } from "./watchers.server";

const JO = "jo@pauseai.uk";
const SAM = "sam@pauseai.uk";

/** A draft mailing to politicians, made by `by`: its ID. */
async function mailing(by = JO): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO mailings (title, audience, channel, provider, filter, body, created_by, state)
     VALUES ('', 'politicians', 'email', 'gmail', '{}', '{}', $1, 'draft') RETURNING id::int AS id`,
    [by],
  );
  return id;
}

/** The same, as a database from before mailings had a provider makes it. */
async function mailingBeforeProviders(by: string): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO mailings (title, audience, channel, filter, body, created_by, state)
     VALUES ('', 'politicians', 'email', '{}', '{}', $1, 'draft') RETURNING id::int AS id`,
    [by],
  );
  return id;
}

/** A campaign with `slug`, made by `by` unless it's one of the code's, with none. */
async function campaign(slug: string, by: string | null = JO): Promise<void> {
  await query(
    `INSERT INTO campaigns (slug, title, created_by, created_at)
     VALUES ($1, $1, $2::text, CASE WHEN $2::text IS NOT NULL THEN now() END)`,
    [slug, by],
  );
}

describeWithDatabase("watchers", () => {
  useTestDatabase();

  it("starts a staff member watching for their first reason, and stops them", async () => {
    await addStaff(JO);
    await addStaff(SAM);
    const id = await mailing();
    expect(await watch({ mailing: id }, "Jo@PauseAI.uk", "created")).toBe(true);
    // Acting again keeps why they started.
    expect(await watch({ mailing: id }, JO, "scheduled")).toBe(false);
    expect(await watch({ mailing: id }, SAM, "answered")).toBe(true);
    expect(await watchersOf({ mailing: id })).toEqual([
      { email: JO, why: "created", since: expect.any(Date) },
      { email: SAM, why: "answered", since: expect.any(Date) },
    ]);
    expect(await stopWatching({ mailing: id }, JO)).toBe(true);
    expect(await stopWatching({ mailing: id }, JO)).toBe(false);
    expect((await watchersOf({ mailing: id })).map((watcher) => watcher.email)).toEqual([SAM]);
  });

  it("starts nobody but a staff account watching: not a job, nor someone removed", async () => {
    const id = await mailing();
    expect(await watch({ mailing: id }, "whatsapp", "scheduled")).toBe(false);
    expect(await watch({ mailing: id }, JO, "created")).toBe(false);
    expect(await watchersOf({ mailing: id })).toEqual([]);
  });

  it("starts a staff member watching a campaign, apart from any mailing", async () => {
    await addStaff(JO);
    await campaign("back-the-bill");
    expect(await watch({ campaign: "back-the-bill" }, JO, "created")).toBe(true);
    expect(await watch({ campaign: "back-the-bill" }, JO, "published")).toBe(false);
    expect(await watchersOf({ campaign: "back-the-bill" })).toEqual([
      { email: JO, why: "created", since: expect.any(Date) },
    ]);
    expect(await watchersOf({ mailing: await mailing() })).toEqual([]);
    expect(await stopWatching({ campaign: "back-the-bill" }, JO)).toBe(true);
    expect(await watchersOf({ campaign: "back-the-bill" })).toEqual([]);
  });

  it("starts or stops someone watching as they press Watch, unless what they'd watch is gone", async () => {
    await addStaff(JO);
    const id = await mailing();
    await campaign("back-the-bill");
    expect(await changeWatching({ mailing: id }, JO, true)).toBe(true);
    expect(await changeWatching({ campaign: "back-the-bill" }, JO, true)).toBe(true);
    expect((await watchersOf({ mailing: id })).map((watcher) => watcher.why)).toEqual(["pressed watch"]);
    expect(await changeWatching({ mailing: id }, JO, false)).toBe(true);
    expect(await watchersOf({ mailing: id })).toEqual([]);
    expect(await changeWatching({ mailing: 99999 }, JO, true)).toBe(false);
    expect(await changeWatching({ campaign: "gone" }, JO, true)).toBe(false);
  });

  it("starts a staff member watching a conference, by the button, till it's gone", async () => {
    await addStaff(JO);
    const { id } = await addRow("conferences", { slug: "pausecon-2027", name: "PauseCon 2027", created_by: JO });
    expect(await changeWatching({ conference: id }, JO, true)).toBe(true);
    expect(await watchersOf({ conference: id })).toEqual([
      { email: JO, why: "pressed watch", since: expect.any(Date) },
    ]);
    expect(await changeWatching({ conference: id }, JO, false)).toBe(true);
    expect(await watchersOf({ conference: id })).toEqual([]);
    expect(await changeWatching({ conference: 99999 }, JO, true)).toBe(false);
  });

  it("names everyone watching any of several mailings once each, to copy an email to", async () => {
    await addStaff(JO);
    await addStaff(SAM);
    const [one, two, other] = [await mailing(), await mailing(), await mailing()];
    await watch({ mailing: one }, SAM, "created");
    await watch({ mailing: one }, JO, "scheduled");
    await watch({ mailing: two }, JO, "created");
    await watch({ mailing: other }, "lee@pauseai.uk", "created");
    expect(await watchersOfAny({ mailings: [one, two] })).toEqual([JO, SAM]);
    expect(await watchersOfAny({ mailings: [] })).toEqual([]);
    // And any of several campaigns, with the mailings or without.
    await campaign("back-the-bill");
    await addStaff("lee@pauseai.uk");
    await watch({ campaign: "back-the-bill" }, "lee@pauseai.uk", "created");
    expect(await watchersOfAny({ mailings: [two], campaigns: ["back-the-bill"] })).toEqual([JO, "lee@pauseai.uk"]);
    expect(await watchersOfAny({ campaigns: ["back-the-bill"] })).toEqual(["lee@pauseai.uk"]);
    expect(await watchersOfAny({})).toEqual([]);
  });
});

describeWithDatabase("migration 0171_watchers", MAKES_DATABASES, () => {
  const db = useDatabaseUpTo("0170");

  it("starts everyone today's emails copy watching: the maker, the template's submitter, the last scheduler; a campaign's maker and last publisher", async () => {
    for (const email of [JO, SAM, "lee@pauseai.uk"])
      await query("INSERT INTO staff_accounts (email, added_by) VALUES ($1, 'test')", [email]);
    const written = await mailingBeforeProviders(JO);
    // Made by someone who's no longer staff, so only its scheduler watches it.
    const left = await mailingBeforeProviders("gone@pauseai.uk");
    const [{ variant }] = await query<{ variant: number }>(
      `INSERT INTO whatsapp_template_variants (body, status, created_by) VALUES ('{}', 'draft', $1)
       RETURNING id::int AS variant`,
      [SAM],
    );
    const [{ template }] = await query<{ template: number }>(
      `INSERT INTO whatsapp_templates (name, default_variant_id) VALUES ('Saturday', $1) RETURNING id::int AS template`,
      [variant],
    );
    const [{ text }] = await query<{ text: number }>(
      `INSERT INTO mailings (title, audience, channel, topic, filter, body, created_by, state, template_id)
       VALUES ('', 'supporters', 'text', 'newsletter', '{}', '{}', $1, 'draft', $2) RETURNING id::int AS text`,
      [JO, template],
    );
    // Scheduled twice: only the last scheduler is told today. A job's entry names no one.
    await query(
      `INSERT INTO audit_log (actor, action, details) VALUES
         ('sam@pauseai.uk', 'schedule mailing', jsonb_build_object('id', $1::bigint)),
         ('lee@pauseai.uk', 'schedule mailing', jsonb_build_object('id', $2::bigint)),
         ('jo@pauseai.uk', 'schedule broadcast', jsonb_build_object('id', $3::bigint)),
         ('lee@pauseai.uk', 'schedule broadcast', jsonb_build_object('id', $3::bigint)),
         ('whatsapp', 'schedule broadcast', jsonb_build_object('id', $3::bigint))`,
      [left, left, text],
    );

    // A campaign staff made, its letter published twice; and one of the code's, with no maker.
    await campaign("made", JO);
    await campaign("in-the-code", null);
    await query(
      `INSERT INTO campaign_letters (campaign, subject, body, published_at, published_by) VALUES
         ('made', 'One', '{}', now() - interval '2 days', 'sam@pauseai.uk'),
         ('in-the-code', 'One', '{}', now() - interval '2 days', 'sam@pauseai.uk'),
         ('in-the-code', 'Two', '{}', now() - interval '1 day', 'lee@pauseai.uk')`,
    );

    expect(migrate(db.url, { appliedUpTo: "0170" })).toContain("0171_watchers");

    expect(
      await query(
        "SELECT campaign_slug AS slug, email, why FROM watchers WHERE campaign_slug IS NOT NULL ORDER BY 1, 2",
      ),
    ).toEqual([
      { slug: "in-the-code", email: "lee@pauseai.uk", why: "published" },
      { slug: "made", email: JO, why: "created" },
      { slug: "made", email: SAM, why: "published" },
    ]);
    expect(
      await query(
        "SELECT mailing_id::int AS id, email, why FROM watchers WHERE mailing_id IS NOT NULL ORDER BY mailing_id, email",
      ),
    ).toEqual([
      { id: written, email: JO, why: "created" },
      { id: left, email: "lee@pauseai.uk", why: "scheduled" },
      { id: text, email: JO, why: "created" },
      { id: text, email: "lee@pauseai.uk", why: "scheduled" },
      { id: text, email: SAM, why: "submitted" },
    ]);
  });
});

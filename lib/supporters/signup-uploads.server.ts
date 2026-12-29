import "server-only";
import type { Country, Organisation } from "@/lib/organisations";
import { staffMoment } from "@/lib/staff-time";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { emailSettingsCopy, settingsDate } from "@/lib/content/email-settings";
import { NOTICE_DAYS, sendBulkNotice } from "./preference-links.server";
import { createHash } from "node:crypto";
import { now } from "@/lib/now";
import {
  readSignupFile,
  signupEventColumns,
  signupRows,
  SIGNUP_KIND,
  SIGNUP_KINDS,
  whatsappRows,
  type SignupFileRead,
  type SignupPlan,
  type SignupPlanRow,
  type SignupKind,
  type SignupRow,
  type SignupUploadInput,
} from "./signup-csv";
import { logChange } from "@/lib/server/audit.server";
import { config } from "@/lib/server/config.server";
import { query, transaction } from "@/lib/server/db.server";
import { startLumaImport } from "@/lib/server/outside-services/netlify-functions.server";
import { addLumaGuests } from "@/lib/server/outside-services/luma-guests.server";
import { refreshSupportersList } from "./facts.server";
import { lookUpPlaces } from "./places.server";
import { linkSupporters } from "./records.server";

// Uploading a CSV of paper sign-ups, of a WhatsApp group's members, or of a
// bulk upload's list: what it would do, for the preview, and doing it. Each
// person becomes a form entry, with the town their row gives, and with a yes
// for a paper upload's event, a guest on Luma. Nothing is kept of the file but its name.
// docs/concepts/supporters.md, "Form entries".

/** An event a file can sign people up for: one to come, on a calendar we manage. */
export type SignupEventChoice = { id: string; name: string; startAt: Date; url: string };

/** The events a file can sign people up for, soonest first. */
export async function signupEventChoices(): Promise<SignupEventChoice[]> {
  return query<SignupEventChoice>(
    `SELECT id, name, start_at AS "startAt", url FROM luma_events
     WHERE access = 'manage' AND removed_at IS NULL AND start_at >= $1 ORDER BY start_at, id`,
    [now()],
  );
}

/** The kinds of upload the organisation offers, in SIGNUP_KINDS' order: those whose form it has a row of `forms` for. */
export async function signupKinds(): Promise<SignupKind[]> {
  const forms = new Set(
    (
      await query<{ form: string }>("SELECT form FROM forms WHERE form = ANY($1::text[])", [
        SIGNUP_KINDS.map((kind) => SIGNUP_KIND[kind].form),
      ])
    ).map((row) => row.form),
  );
  return SIGNUP_KINDS.filter((kind) => forms.has(SIGNUP_KIND[kind].form));
}

/**
 * The time a paper or bulk entry is dated: midday in the organisation's zone
 * on the date on the forms or the list, which says the day and no more.
 */
function entryTime(signedOn: string, organisation: Organisation): string {
  return staffMoment(signedOn, 12, 0, organisation).toISOString();
}

/** Why a file can't be previewed: it can't be read, or what the form chose doesn't fit it. */
export type SignupUploadRefused = Extract<SignupFileRead, { ok: false }> | { ok: false; reason: "bad-choice" };

/**
 * The entries an upload would repeat, as an SQL condition on `form_entries`
 * whose three values start at `$first`: a paper upload's, of the same date
 * collected, in the organisation's zone, whatever time of it they're kept
 * at; a bulk upload's, of any, so a longer copy of a list adds only its new
 * people.
 */
function repeated(
  input: SignupUploadInput,
  first: number,
  organisation: Organisation,
): { sql: string; values: unknown[] } {
  const [form, from, to] = [first, first + 1, first + 2].map((n) => `$${n}`);
  const day = (signedOn: string) => staffMoment(signedOn, 0, 0, organisation).toISOString();
  const next = new Date(`${input.signedOn}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const ever = SIGNUP_KIND[input.kind].onceEver;
  return {
    sql: `form = ${form} AND (${from}::timestamptz IS NULL OR (created_at >= ${from} AND created_at < ${to}::timestamptz))`,
    values: [
      SIGNUP_KIND[input.kind].form,
      ever ? null : day(input.signedOn),
      ever ? null : day(next.toISOString().slice(0, 10)),
    ],
  };
}

/** What's held of the people in a file, by email and by mobile, with whose email was erased, for a kind that holds them back. */
async function whatWeHold(rows: SignupRow[], input: SignupUploadInput, organisation: Organisation) {
  const again = repeated(input, 2, organisation);
  const emails = rows.map((row) => row.email);
  const phones = rows.flatMap((row) => (row.phone ? [row.phone] : []));
  const lower = async (sql: string, values: unknown[]) =>
    new Set((await query<{ email: string }>(sql, values)).map((row) => row.email));
  const [known, blocked, erased, entered, going, numbers, holds] = await Promise.all([
    lower("SELECT DISTINCT email FROM supporter_identity WHERE email = ANY($1::text[])", [emails]),
    lower("SELECT address AS email FROM email_blocks WHERE address = ANY($1::text[])", [emails]),
    lower(
      "SELECT email FROM unnest($1::text[]) email WHERE EXISTS (SELECT 1 FROM email_erased e WHERE e.email_hash = email_hash(email))",
      [SIGNUP_KIND[input.kind].holdsErasedEmails ? emails : []],
    ),
    lower(
      `SELECT DISTINCT email_lower AS email FROM form_entries WHERE email_lower = ANY($1::text[]) AND ${again.sql}`,
      [emails, ...again.values],
    ),
    lower(
      `SELECT p.email FROM luma_guests g JOIN luma_people p USING (user_id)
       WHERE g.event_id = $1 AND g.removed_at IS NULL AND g.approval_status <> 'declined' AND p.email = ANY($2::text[])
       UNION
       SELECT f.email_lower FROM form_entry_luma l JOIN form_entries f ON f.id = l.entry_id
       WHERE l.event_id = $1 AND l.status = 'added' AND f.email_lower = ANY($2::text[])`,
      [input.eventId, emails],
    ),
    query<{ given: string; number: string; held: boolean }>(
      `SELECT given, given AS number, EXISTS (SELECT 1 FROM supporter_contact c WHERE c.phone = given) AS held
       FROM unnest($1::text[]) given`,
      [phones],
    ),
    // What stops all bulk email to each, which a new entry's yes can't get past, and whether they've had a notice of it lately.
    query<{ email: string; reason: string; noticed: boolean }>(
      `SELECT e.email, d.reason, EXISTS (
           SELECT 1 FROM email_sends s WHERE s.purpose = 'bulk-notice' AND s.address = e.email
             AND s.at > now() - make_interval(days => $2)) AS noticed
       FROM unnest($1::text[]) e (email)
         CROSS JOIN LATERAL contact_permission('newsletter', 'email', e.email) d
       WHERE d.reason IN ('no-bulk-email', 'do-not-email')`,
      [emails, NOTICE_DAYS],
    ),
  ]);
  // Only a kind whose rules say so emails someone with "No bulk emails": the email is for someone who has just signed one of our forms.
  const notices = new Map(
    holds
      .filter((hold) => hold.reason !== "no-bulk-email" || (SIGNUP_KIND[input.kind].bulkNotice && !hold.noticed))
      .map((hold) => [hold.email, hold.reason === "no-bulk-email" ? ("bulk" as const) : ("no-email" as const)]),
  );
  return { known, blocked, erased, entered, going, numbers, notices };
}

/**
 * What a file would do: each person's pile, and how they're known already.
 * Two people on one number are merged wherever they're seen (supporters.ts),
 * so a later row on the same one is known by it, as is any on a number we hold.
 */
export async function planSignupUpload(input: SignupUploadInput): Promise<SignupPlan | SignupUploadRefused> {
  const organisation = await currentOrganisation();
  const { country } = organisation;
  // A kind the organisation doesn't offer, sent by hand, is no kind at all.
  if (!(await signupKinds()).includes(input.kind)) return { ok: false, reason: "bad-choice" };
  const file = readSignupFile(input.csv, input.kind, country);
  if (!file.ok) return file;
  const fits =
    /^\d{4}-\d{2}-\d{2}$/.test(input.signedOn) &&
    !Number.isNaN(Date.parse(input.signedOn)) &&
    // Only paper forms sign anyone up for an event.
    (SIGNUP_KIND[input.kind].events || !input.eventId) &&
    (input.eventId ? Boolean(input.eventColumn && signupEventColumns(file).includes(input.eventColumn)) : true);
  if (fits && input.kind === "whatsapp") return planWhatsappUpload(input, file, country);
  const events = input.eventId ? await signupEventChoices() : [];
  const event = events.find((choice) => choice.id === input.eventId);
  if (!fits || (input.eventId && !event)) return { ok: false, reason: "bad-choice" };

  const read = signupRows(file, input.eventId ? input.eventColumn : null, country);
  const held = await whatWeHold(read, input, organisation);
  const seen = new Set(held.numbers.filter((n) => n.held).map((n) => n.number));
  const rows = read.map((row): SignupPlanRow => {
    const problem =
      row.problem ??
      (held.erased.has(row.email)
        ? ({ kind: "erased-email" } as const)
        : held.blocked.has(row.email)
          ? ({ kind: "blocked" } as const)
          : null);
    const number = held.numbers.find((n) => n.given === row.phone)?.number;
    const byMobile = Boolean(number && seen.has(number));
    if (!problem && number) seen.add(number);
    const registers = row.going && !held.going.has(row.email);
    const action = registers ? "register" : row.going ? "going" : "none";
    const entered = held.entered.has(row.email);
    return {
      ...row,
      problem,
      pile: problem ? "held" : !registers && entered ? "done" : action,
      known: held.known.has(row.email) ? "email" : byMobile ? "mobile" : null,
      newEntry: !problem && !entered,
      notice: !problem && !entered ? (held.notices.get(row.email) ?? null) : null,
    };
  });
  return signed({ input, eventName: event?.name ?? null, rows });
}

/** A plan's fingerprint, which importing checks is the same as the preview's. */
function signed(plan: Omit<SignupPlan, "signature">): SignupPlan {
  const { input, rows } = plan;
  return {
    ...plan,
    signature: createHash("sha256")
      .update(
        JSON.stringify([
          input.kind,
          input.csv,
          input.eventId,
          input.eventColumn,
          input.signedOn,
          input.note.trim().toLowerCase(),
          rows,
        ]),
      )
      .digest("hex"),
  };
}

/**
 * What a WhatsApp group's file would do. Each number comes in international
 * format (whatsappRows), held back if it can't be, if it's on another row,
 * or if its supporter asked to be forgotten. One already uploaded under the
 * same group's name is done. Any number a supporter gave makes them known.
 */
async function planWhatsappUpload(
  input: SignupUploadInput,
  file: Extract<SignupFileRead, { ok: true }>,
  country: Country,
): Promise<SignupPlan> {
  const read = whatsappRows(file, country);
  const held = await query<{ number: string; known: boolean; erased: boolean; uploaded: boolean }>(
    `SELECT number,
       EXISTS (SELECT 1 FROM supporter_contact c WHERE c.phone = number) AS known,
       EXISTS (SELECT 1 FROM whatsapp_erased e WHERE e.number_hash = whatsapp_number_hash(number)) AS erased,
       EXISTS (
         SELECT 1 FROM form_entries f JOIN signup_upload_entries x ON x.entry_id = f.id
           JOIN signup_uploads u ON u.id = x.upload_id
         WHERE f.form = 'whatsapp-community' AND f.phone = number
           AND lower(btrim(u.note)) = lower(btrim($2))
       ) AS uploaded
     FROM unnest($1::text[]) number`,
    [read.flatMap((row) => (row.phone ? [row.phone] : [])), input.note],
  );
  const of = new Map(held.map((h) => [h.number, h]));
  const times = new Map<string, number>();
  for (const row of read) if (row.phone) times.set(row.phone, (times.get(row.phone) ?? 0) + 1);
  const rows = read.map((row): SignupPlanRow => {
    const h = row.phone ? of.get(row.phone) : undefined;
    const problem =
      row.problem ??
      (times.get(row.phone!)! > 1
        ? ({ kind: "same-phone" } as const)
        : h!.erased
          ? ({ kind: "erased" } as const)
          : null);
    const newEntry = !problem && !h!.uploaded;
    return {
      ...row,
      problem,
      pile: problem ? "held" : newEntry ? "none" : "done",
      known: newEntry && h!.known ? "mobile" : null,
      newEntry,
      notice: null,
    };
  });
  return signed({ input, eventName: null, rows });
}

/**
 * Does what a WhatsApp group's preview said: an upload, and a form entry for
 * each new number, dated now, with its profile name and its town, and their
 * supporters, linked by number. Then each town's place.
 */
async function finishWhatsappUpload(plan: SignupPlan, by: string): Promise<{ uploadId: number }> {
  const { input } = plan;
  const fresh = plan.rows.filter((row) => row.newEntry);
  const heldBack = plan.rows.filter((row) => row.pile === "held").length;
  const uploadId = await transaction(async (db) => {
    const [{ id }] = await query<{ id: number }>(
      `INSERT INTO signup_uploads (kind, filename, signed_on, note, imported, held_back, uploaded_by, uploaded_at)
       VALUES ('whatsapp', $1, $2, $3, $4, $5, $6, $7) RETURNING id::int AS id`,
      [input.filename, input.signedOn, input.note.trim(), fresh.length, heldBack, by, now()],
      db,
    );
    await query(
      `WITH added AS (
         INSERT INTO form_entries (form, created_at, name, phone, city, contact_consent)
         SELECT 'whatsapp-community', $1, name, phone, city, true
         FROM unnest($2::text[], $3::text[], $6::text[]) AS p (name, phone, city)
         RETURNING id, phone)
       INSERT INTO signup_upload_entries (entry_id, upload_id, new_entry, known)
       SELECT a.id, $4, true, k.known FROM added a JOIN unnest($3::text[], $5::text[]) AS k (phone, known) USING (phone)`,
      [
        now(),
        fresh.map((row) => row.name),
        fresh.map((row) => row.phone),
        id,
        fresh.map((row) => row.known),
        fresh.map((row) => row.city),
      ],
      db,
    );
    await linkSupporters(db);
    await refreshSupportersList(db);
    await logChange(by, "import sign-ups", { uploadId: id, imported: fresh.length, heldBack }, db);
    return id;
  });
  // Their towns' places now, rather than at the next Luma import.
  await lookUpPlaces();
  await refreshSupportersList();
  return { uploadId };
}

/** A file gone in, by its upload's ID; or one that can no longer go in as shown, with what it would do now. */
export type SignupUploadDone = { uploadId: number } | { changed: SignupPlan };

/** What the import's action answers with its refusal when the file can no longer go in as shown: what it would do now. */
export type SignupUploadChanged = { changed: { plan: SignupPlan } };

/** What finishing a file came to: that, or why it can't be read or its choices don't fit it. */
export type SignupUploadFinished = SignupUploadDone | SignupUploadRefused;

/**
 * Does what the preview said, if `signature` says it would still do the same:
 * the form entries and their supporters together, then Luma, whose answers are
 * kept as they come. An entry already there that Luma didn't take moves to this
 * upload, whose registering it is now.
 */
export async function finishSignupUpload(
  input: SignupUploadInput,
  signature: string,
  by: string,
): Promise<SignupUploadFinished> {
  const plan = await planSignupUpload(input);
  if ("ok" in plan) return plan;
  // The note says where the forms came from, or which group, on everyone's history, so nothing goes in without one.
  if (!input.note.trim()) return { ok: false, reason: "bad-choice" };
  if (plan.signature !== signature) return { changed: plan };
  if (input.kind === "whatsapp") return finishWhatsappUpload(plan, by);

  const fresh = plan.rows.filter((row) => row.newEntry);
  const registering = plan.rows.filter((row) => row.pile === "register");
  const heldBack = plan.rows.filter((row) => row.pile === "held").length;
  const form = SIGNUP_KIND[input.kind].form;
  const organisation = await currentOrganisation();
  const { uploadId, entries } = await transaction(async (db) => {
    const [{ id }] = await query<{ id: number }>(
      `INSERT INTO signup_uploads (kind, filename, signed_on, note, event_id, imported, held_back, uploaded_by, uploaded_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id::int AS id`,
      [input.kind, input.filename, input.signedOn, input.note.trim(), input.eventId, fresh.length, heldBack, by, now()],
      db,
    );
    const added = await query<{ id: number; email: string }>(
      `INSERT INTO form_entries (form, created_at, name, email, phone, postcode, city, contact_consent)
       SELECT $7, $1, *, true FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[])
       RETURNING id::int AS id, email`,
      [
        entryTime(input.signedOn, organisation),
        fresh.map((row) => row.name),
        fresh.map((row) => row.email),
        fresh.map((row) => row.phone),
        fresh.map((row) => row.postcode),
        fresh.map((row) => row.city),
        form,
      ],
      db,
    );
    const again = repeated(input, 3, organisation);
    const earlier = await query<{ id: number; email: string }>(
      `SELECT id::int AS id, email FROM form_entries
       WHERE email = ANY($1::text[]) AND NOT id = ANY($2::bigint[]) AND ${again.sql}`,
      [registering.map((row) => row.email), added.map((row) => row.id), ...again.values],
      db,
    );
    const entries = [...added, ...earlier];
    // What the preview said of each, kept as it was: Luma's answer is added once it's given.
    const rowOf = new Map(plan.rows.map((row) => [row.email, row]));
    await query(
      `INSERT INTO signup_upload_entries (entry_id, upload_id, new_entry, known, luma)
       SELECT unnest($1::bigint[]), $2, unnest($3::boolean[]), unnest($4::text[]), unnest($5::text[])
       ON CONFLICT (entry_id) DO UPDATE SET upload_id = EXCLUDED.upload_id, new_entry = EXCLUDED.new_entry,
         known = EXCLUDED.known, luma = EXCLUDED.luma`,
      [
        entries.map((entry) => entry.id),
        id,
        entries.map((entry) => rowOf.get(entry.email)!.newEntry),
        entries.map((entry) => rowOf.get(entry.email)!.known),
        entries.map((entry) => (rowOf.get(entry.email)!.pile === "going" ? "going" : null)),
      ],
      db,
    );
    await linkSupporters(db);
    await refreshSupportersList(db);
    await logChange(by, "import sign-ups", { uploadId: id, imported: fresh.length, heldBack }, db);
    return { uploadId: id, entries };
  });

  if (input.eventId && registering.length > 0) {
    const statuses = await addLumaGuests(
      input.eventId,
      registering.map(({ name, email, postcode }) => ({ name, email, postcode })),
    );
    const said = entries.flatMap((entry) => {
      const status = statuses.get(entry.email);
      return status ? [{ id: entry.id, status }] : [];
    });
    await query(
      `INSERT INTO form_entry_luma (entry_id, event_id, status)
       SELECT unnest($1::bigint[]), $2, unnest($3::text[])
       ON CONFLICT (entry_id, event_id) DO UPDATE SET status = EXCLUDED.status`,
      [said.map((row) => row.id), input.eventId, said.map((row) => row.status)],
    );
    await query(
      `UPDATE signup_upload_entries u SET luma = s.status
       FROM unnest($1::bigint[], $2::text[]) AS s(entry_id, status) WHERE u.entry_id = s.entry_id`,
      [said.map((row) => row.id), said.map((row) => row.status)],
    );
    // Our copy of the event's guests, with those just registered, without waiting for the next run: its
    // guests due to be read again however lately they were (eventsDueGuests in luma-import.server.ts), and a run
    // started. One already going does nothing, and the next scheduled run reads them.
    await query("UPDATE luma_events SET guests_synced_at = NULL WHERE id = $1", [input.eventId]);
    await startLumaImport();
  }
  // Signing the form is joining the list, so each new entry with "No bulk emails" is told how to lift it.
  const where = emailSettingsCopy.bulkNotice.paper(
    input.note.trim(),
    settingsDate(new Date(entryTime(input.signedOn, organisation))),
  );
  const noticed = new Set(plan.rows.filter((row) => row.notice === "bulk").map((row) => row.email));
  for (const entry of entries) {
    if (noticed.has(entry.email)) await sendBulkNotice(entry.id, where);
  }
  // Their postcodes' and towns' places and MPs now, rather than at the next Luma import, which also looks up any left over.
  await lookUpPlaces();
  await refreshSupportersList();
  return { uploadId };
}

/** An upload, in the list of them. */
export type SignupUploadSummary = {
  id: number;
  kind: SignupKind;
  filename: string;
  signedOn: string;
  note: string | null;
  eventName: string | null;
  /** The event's ID, for its staff page. */
  eventId: string | null;
  imported: number;
  heldBack: number;
  uploadedBy: string;
  uploadedAt: Date;
};

/** A person an upload added. */
export type SignupUploadPerson = {
  entryId: number;
  /** '' for a WhatsApp member without a profile name. */
  name: string;
  /** Null for a WhatsApp member. */
  email: string | null;
  phone: string | null;
  postcode: string | null;
  /** Their town and its state, as their row gave them. */
  city: string | null;
  /** Whether the upload made their form entry, rather than finding it there from an earlier one of the same day's forms. */
  newEntry: boolean;
  /** How they were already a supporter when it was imported, or null if they were new. */
  known: "email" | "mobile" | null;
  /** Already going to the upload's event, or what Luma said to registering them; null if neither. */
  luma: "going" | "added" | "skipped" | "not-configured" | "failed" | null;
  supporterId: number | null;
};

const UPLOAD_COLUMNS = `u.id::int AS id, u.kind, u.filename, u.signed_on::text AS "signedOn", u.note, e.name AS "eventName", u.event_id AS "eventId",
  u.imported, u.held_back AS "heldBack", u.uploaded_by AS "uploadedBy", u.uploaded_at AS "uploadedAt"`;

/** How many uploads the page lists: there's little reason to look further back. */
const UPLOADS_LISTED = 50;

/** The latest uploads, newest first. */
export async function listSignupUploads(): Promise<SignupUploadSummary[]> {
  return query<SignupUploadSummary>(
    `SELECT ${UPLOAD_COLUMNS} FROM signup_uploads u LEFT JOIN luma_events e ON e.id = u.event_id
     ORDER BY u.uploaded_at DESC, u.id DESC LIMIT $1`,
    [UPLOADS_LISTED],
  );
}

/** How long after an upload its page waits for the Luma import it started: longer than a run takes to start and go. */
const LUMA_READING_FOR = "10 minutes";

/**
 * Whether the Luma import an upload started (startLumaImport) is still to
 * read its event's guests: it registered someone, lately, on a build that can
 * start a run, and the event's guests haven't been read since.
 */
async function lumaReading(id: number): Promise<boolean> {
  if (config.localBuild || !config.cronSecret) return false;
  const [row] = await query<{ reading: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM signup_uploads u JOIN luma_events e ON e.id = u.event_id
       WHERE u.id = $1 AND u.uploaded_at > $2::timestamptz - interval '${LUMA_READING_FOR}'
         AND (e.guests_synced_at IS NULL OR e.guests_synced_at < u.uploaded_at)
         AND EXISTS (SELECT 1 FROM signup_upload_entries x WHERE x.upload_id = u.id AND x.luma = 'added')
     ) AS reading`,
    [id, now()],
  );
  return row.reading;
}

/** An upload and the people still in it, or undefined if there's no such upload. */
export async function getSignupUpload(
  id: number,
): Promise<(SignupUploadSummary & { people: SignupUploadPerson[]; lumaReading: boolean }) | undefined> {
  const [upload] = await query<SignupUploadSummary>(
    `SELECT ${UPLOAD_COLUMNS} FROM signup_uploads u LEFT JOIN luma_events e ON e.id = u.event_id WHERE u.id = $1`,
    [id],
  );
  if (!upload) return undefined;
  const people = await query<SignupUploadPerson>(
    `SELECT f.id::int AS "entryId", f.name, f.email, f.phone, f.postcode, f.city,
       u.new_entry AS "newEntry", u.known, u.luma, k.supporter_id::int AS "supporterId"
     FROM signup_upload_entries u JOIN form_entries f ON f.id = u.entry_id
       LEFT JOIN supporter_links k ON k.form_entry_id = f.id
     WHERE u.upload_id = $1 ORDER BY f.id`,
    [id],
  );
  return { ...upload, people, lumaReading: await lumaReading(id) };
}

import "server-only";
import { isLettersInboxAddress } from "@/lib/letters/letters-inbox.server";
import {
  checkMailingDoc,
  isBlankMailing,
  isUnwritten,
  letterFor,
  type MailingDoc,
  type MailingRecipientValues,
} from "./doc";
import { MAX_ATTACHMENT_BYTES } from "./attachments";
import { scheduleProblems, type ScheduleProblem } from "./schedule";
import { toHtml, toText } from "@/lib/letters/format";
import { now } from "@/lib/now";
import { sendsAt } from "@/lib/staff-time";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { gmailAccount } from "@/lib/email/gmail-accounts.server";
import { transition } from "@/lib/letters/lifecycle.server";
import { gmailEmail, mailingChannel, postmarkEmail } from "./channels.server";
import type { ChannelResult } from "@/lib/letters/channels.server";
import { politicianAudience, type PoliticianRecipient } from "./recipients.server";
import type { Attachment } from "@/lib/server/outside-services/postmark.server";
import type { Choosing } from "@/lib/politicians/filters";
import {
  findPastedLines,
  listPoliticians,
  mailingPoliticians,
  type Pasted,
  type PastedBy,
  type Politician,
} from "@/lib/politicians/records.server";
import { politiciansSearch, POLITICIANS_LIST } from "@/lib/politicians/list-search";
import { storedFilter, type Picked, type StoredFilter, type FilterListOf } from "@/lib/stored-filters";
import { type Params } from "@/lib/list-params";
import { sql } from "@/lib/server/sql.server";
import { checkStoredFilter } from "@/lib/server/stored-filters.server";
import { politiciansFilterProblems } from "@/lib/politicians/filter-problems.server";
import { mailingsCopy } from "./copy";
import { watch } from "@/lib/email/watchers.server";

// A mailing written on the site: a draft from the first change worth
// keeping, saved with a version number so that a second person editing it
// is told rather than overwritten; then scheduled, which fixes who gets it,
// a PauseAI letter each; then sent. Stopping a scheduled mailing makes it a
// draft again, and stopping one that's sending sends no more.

export type MailingState = "draft" | "scheduled" | "sending" | "sent" | "cancelled";

export type MailingAttachmentSummary = { id: number; filename: string; contentType: string; size: number };

export type WrittenMailing = {
  id: number;
  filter: StoredFilter;
  subject: string;
  body: MailingDoc;
  /** The ask it makes, by slug. */
  ask: string | null;
  createdBy: string;
  /** Whose account it's sent from, and the name it's from. */
  sentFrom: string | null;
  fromName: string | null;
  dueAt: Date | null;
  state: MailingState;
  version: number;
  attachments: MailingAttachmentSummary[];
};

/** What a save can change. */
export type MailingChanges = Partial<
  Pick<WrittenMailing, "filter" | "subject" | "body" | "ask" | "sentFrom" | "fromName" | "dueAt"> & {
    /** A text's, which has no subject to be its title. */
    title: string;
    /** The WhatsApp template a text goes on. */
    templateId: number | null;
    /** What sends an email to supporters: a broadcast's BroadcastSendBy (lib/broadcasts/broadcasts.ts), checked before it's saved. */
    sendBy: string;
    /** When a broadcast to supporters stops, in minutes after its time; null for the most (sendingStopsAt in lib/broadcasts/broadcasts.ts). */
    finishMinutes: number | null;
  }
>;

/** Each change, by its column. */
const COLUMNS: Record<keyof MailingChanges, string> = {
  filter: "filter",
  subject: "subject",
  body: "body",
  ask: "ask",
  sentFrom: "sent_from",
  fromName: "from_name",
  dueAt: "due_at",
  title: "title",
  templateId: "template_id",
  sendBy: "send_by",
  finishMinutes: "finish_minutes",
};

/** A save, or why not: someone else saved since, it's no longer a draft, or it's gone. */
export type SaveResult = { saved: true; version: number } | { saved: false; reason: "conflict" | "not-draft" | "gone" };

const SELECT_WRITTEN = `
  SELECT m.id::int AS id, m.filter, m.subject, m.body, m.ask, m.created_by AS "createdBy", m.sent_from AS "sentFrom",
    m.from_name AS "fromName", m.due_at AS "dueAt", m.state, m.version,
    coalesce((SELECT json_agg(json_build_object('id', a.id, 'filename', a.filename, 'contentType', a.content_type, 'size', octet_length(a.content))
                ORDER BY a.id) FROM mailing_attachments a WHERE a.mailing_id = m.id), '[]') AS attachments
  FROM mailings m WHERE m.body IS NOT NULL`;

/** The values a save writes, as SQL's parameters: JSON as text, the rest as it is. */
function columnValue(name: keyof MailingChanges, value: unknown): unknown {
  return ["filter", "body"].includes(name) ? JSON.stringify(value) : value;
}

/** The changes that are set, as `column = $n` and their values, from $`first`. */
function assignments(changes: MailingChanges, first: number): [string[], unknown[]] {
  const set = (Object.keys(COLUMNS) as (keyof MailingChanges)[]).filter((name) => changes[name] !== undefined);
  // The title is the subject, for the list of mailings.
  const sql = set.flatMap((name, i) =>
    name === "subject" ? [`subject = $${first + i}`, `title = $${first + i}`] : [`${COLUMNS[name]} = $${first + i}`],
  );
  return [sql, set.map((name) => columnValue(name, changes[name]))];
}

/**
 * A save's changes as the editor sends them, if each is what it should be:
 * the letter as a mailing's may be, a time that's a time. The filter isn't
 * among them: it's changed from the list (Change who).
 */
export function mailingChangesFrom(value: unknown): MailingChanges | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const changes: MailingChanges = {};
  const textOrNull = (one: unknown) => one === null || typeof one === "string";
  for (const [name, one] of Object.entries(value)) {
    if (name === "subject" && typeof one === "string") changes.subject = one;
    else if (name === "body" && checkMailingDoc(one)) changes.body = checkMailingDoc(one);
    else if ((name === "ask" || name === "fromName") && textOrNull(one)) changes[name] = (one as string | null) || null;
    // Never the letters inbox, which sends supporters' letters and nothing else.
    else if (name === "sentFrom" && textOrNull(one) && !isLettersInboxAddress(String(one ?? "")))
      changes.sentFrom = (one as string | null)?.toLowerCase() || null;
    else if (name === "dueAt" && (one === null || (one instanceof Date && !Number.isNaN(one.getTime())))) {
      changes.dueAt = one;
    } else return undefined;
  }
  return changes;
}

/** Makes a draft to the politicians `filter` finds, by `by`, with its first changes. Returns its ID and version. */
export async function createDraft(
  by: string,
  filter: StoredFilter & { list: "politicians" },
  changes: MailingChanges,
): Promise<{ id: number; version: number }> {
  return transaction(async (db) => {
    const [{ id }] = await query<{ id: number }>(
      `INSERT INTO mailings (title, audience, channel, filter, body, created_by, state)
       VALUES ('', 'politicians', 'email', $1, $2, $3, 'draft') RETURNING id::int AS id`,
      [JSON.stringify(filter), JSON.stringify(changes.body ?? { type: "doc", content: [] }), by],
      db,
    );
    const [sql, values] = assignments({ ...changes, filter: undefined }, 2);
    if (sql.length) await query(`UPDATE mailings SET ${sql.join(", ")} WHERE id = $1`, [id, ...values], db);
    await logChange(by, "create mailing", { id }, db);
    await watch({ mailing: id }, by, "created", db);
    return { id, version: 1 };
  });
}

/**
 * Makes a draft that copies mailing `id` to politicians, by `by`: who it's
 * to, its subject, letter and ask, and whose Gmail and name it's from; not
 * when it goes, or its files. Returns the draft's ID; undefined for no such
 * mailing written here.
 */
export async function copyMailing(id: number, by: string): Promise<number | undefined> {
  const from = await getWrittenMailing(id);
  if (!from) return undefined;
  const { subject, body, ask, sentFrom, fromName } = from;
  // A mailing to politicians has their filter.
  const filter = from.filter as StoredFilter & { list: "politicians" };
  return (await createDraft(by, filter, { subject, body, ask, sentFrom, fromName })).id;
}

/** Who's ticked for a mailing: its ticks, or, for one from before ticks, everyone its filter finds now. */
async function pickedIds(filter: StoredFilter): Promise<number[]> {
  if (filter.picked) return filter.picked.ids;
  return (await mailingPoliticians(politiciansSearch(filter.params).filter)).map((politician) => politician.id);
}

/** Those the politicians list's `params` find, every page of them, by ID. */
export async function foundIds(params: Params): Promise<number[]> {
  return (await mailingPoliticians(politiciansSearch(params).filter)).map((politician) => politician.id);
}

/**
 * Ticks for a mailing: `ids`, and, when they're everyone the list's
 * `params` found, that filter, now, and who it found.
 */
export function picksOf(ids: number[], params?: Params): StoredFilter & { list: "politicians" } {
  const picked: Picked = { ids };
  if (params)
    picked.from = { params: storedFilter(POLITICIANS_LIST, params).params, at: now().toISOString(), found: ids };
  return { list: "politicians", params: {}, picked };
}

/**
 * A change to who's ticked for a draft: those to tick, those to untick;
 * or, ticking everyone the list's `found` filter finds, that filter, which
 * the mailing then says who it's to by; or, with `clear`, no one, and no
 * filter, to start again.
 */
export type PickChange = { tick?: number[]; untick?: number[]; found?: Params; clear?: boolean };

/**
 * Changes who's ticked for a draft, which counts as a save; a draft from
 * before ticks has everyone its filter finds ticked first. Says whether it
 * changed: not for one that's gone or no longer a draft.
 */
export async function changePicks(id: number, change: PickChange): Promise<boolean> {
  return transaction(async (db) => {
    const [row] = await query<{ filter: unknown }>(
      "SELECT filter FROM mailings WHERE id = $1 AND state = 'draft' AND body IS NOT NULL FOR UPDATE",
      [id],
      db,
    );
    if (!row) return false;
    const filter = checkStoredFilter(POLITICIANS_LIST, row.filter)!;
    const ids = new Set(change.clear ? [] : await pickedIds(filter));
    const found = change.found && (await foundIds(change.found));
    for (const one of [...(change.tick ?? []), ...(found ?? [])]) ids.add(one);
    for (const one of change.untick ?? []) ids.delete(one);
    const picks = found ? picksOf(found, change.found) : picksOf([]);
    picks.picked!.ids = [...ids];
    if (!found && !change.clear && filter.picked?.from) picks.picked!.from = filter.picked.from;
    await query(
      "UPDATE mailings SET filter = $2, version = version + 1, updated_at = now() WHERE id = $1",
      [id, JSON.stringify(picks)],
      db,
    );
    return true;
  });
}

/** The draft the politicians list's `mailing` parameter names; undefined for none, or one no longer a draft. */
export async function choosingFor(mailing: string): Promise<Choosing | undefined> {
  const draft = /^\d+$/.test(mailing) ? await getWrittenMailing(Number(mailing)) : undefined;
  if (draft?.state !== "draft") return undefined;
  const [ticked, [{ pasted }]] = await Promise.all([
    pickedIds(draft.filter),
    query<{ pasted: boolean }>("SELECT pasted IS NOT NULL AS pasted FROM mailings WHERE id = $1", [draft.id]),
  ]);
  return {
    id: draft.id,
    title: draft.subject || mailingsCopy.mailingPages.untitled,
    // Its greeting alone, saved as Choose who leaves the draft, is nothing written yet.
    blank:
      !draft.subject && isUnwritten(draft.body, mailingsCopy.mailingPages.greeting) && draft.attachments.length === 0,
    ticked,
    pasted,
  };
}

/** A line of names pasted, as a draft keeps it: who it found, by ID (Pasted). */
type KeptLine = { line: string; matches: number[]; by: Record<number, PastedBy>; choices: number[]; near?: boolean };

/** The lines of names pasted for a draft, each with who it found, and how many lines found no one. */
export type PastedLines = { lines: (Pasted & { line: string })[]; skipped: number };

/**
 * Looks for who each line pasted while choosing for draft `id` is
 * (findPastedLines), and keeps that for its Paste names tab, in place of
 * the paste before. Says whether it did: not for what's no draft to
 * politicians.
 */
export async function keepPasted(id: number, lines: string[]): Promise<boolean> {
  const found = await findPastedLines(lines);
  const ids = (people: Politician[]) => people.map((one) => one.id);
  const kept: KeptLine[] = found.lines.map(({ line, matches, by, choices, near }) => ({
    line,
    matches: ids(matches),
    by,
    choices: ids(choices),
    ...(near && { near }),
  }));
  const rows = await query(
    `UPDATE mailings SET pasted = $2
     WHERE id = $1 AND state = 'draft' AND audience = 'politicians' AND body IS NOT NULL RETURNING id`,
    [id, JSON.stringify({ lines: kept, skipped: found.skipped })],
  );
  return rows.length > 0;
}

/**
 * The names last pasted for draft `id`, each line with who it found as they
 * are now, leaving out anyone since gone; none if nothing's been pasted.
 */
export async function pastedFor(id: number): Promise<PastedLines> {
  const [row] = await query<{ pasted: { lines: KeptLine[]; skipped: number } | null }>(
    "SELECT pasted FROM mailings WHERE id = $1",
    [id],
  );
  if (!row?.pasted) return { lines: [], skipped: 0 };
  const { lines, skipped } = row.pasted;
  const everyone = [...new Set(lines.flatMap((one) => [...one.matches, ...one.choices]))];
  const people = new Map((await listPoliticians({ ids: everyone }, null)).map((one) => [one.id, one]));
  const them = (ids: number[]) => ids.flatMap((one) => people.get(one) ?? []);
  return { lines: lines.map((one) => ({ ...one, matches: them(one.matches), choices: them(one.choices) })), skipped };
}

/**
 * A mailing written here to those of `list`, the politicians' or, for a
 * broadcast, the supporters', which its caller hands in, as stored;
 * undefined for none, or one imported from Airtable.
 */
export async function getWrittenMailing(
  id: number,
  list: FilterListOf = POLITICIANS_LIST,
): Promise<WrittenMailing | undefined> {
  const [row] = await query<WrittenMailing>(`${SELECT_WRITTEN} AND m.id = $1 AND m.audience = $2`, [id, list.name]);
  if (!row) return undefined;
  return { ...row, filter: checkStoredFilter(list, row.filter)!, body: checkMailingDoc(row.body)! };
}

/** A mailing written here to those of `list`, as someone opens it, which keeps it from being tidied away. */
export async function openWrittenMailing(
  id: number,
  list: FilterListOf = POLITICIANS_LIST,
): Promise<WrittenMailing | undefined> {
  await query("UPDATE mailings SET opened_at = now() WHERE id = $1 AND body IS NOT NULL", [id]);
  return getWrittenMailing(id, list);
}

/** Why a save to `id` at a version didn't happen. */
async function notSaved(id: number, db?: Queryable): Promise<SaveResult> {
  const [row] = await query<{ state: MailingState }>(
    "SELECT state FROM mailings WHERE id = $1 AND body IS NOT NULL",
    [id],
    db,
  );
  return { saved: false, reason: !row ? "gone" : row.state === "draft" ? "conflict" : "not-draft" };
}

/** Saves changes to a draft, if it's still at `version`: no one else has saved it since. */
export async function saveDraft(
  id: number,
  version: number,
  changes: MailingChanges,
  db?: Queryable,
): Promise<SaveResult> {
  const [sql, values] = assignments(changes, 3);
  const [row] = await query<{ version: number }>(
    `UPDATE mailings SET ${[...sql, "version = version + 1", "updated_at = now()"].join(", ")}
     WHERE id = $1 AND version = $2 AND state = 'draft' AND body IS NOT NULL RETURNING version`,
    [id, version, ...values],
    db,
  );
  return row ? { saved: true, version: row.version } : notSaved(id, db);
}

/** Attaches a file to a draft at `version`, which counts as a save; not one too big to send. */
export async function addAttachment(
  id: number,
  version: number,
  file: { filename: string; contentType: string; content: Buffer },
): Promise<SaveResult | { saved: false; reason: "too-big" }> {
  if (file.content.length > MAX_ATTACHMENT_BYTES) return { saved: false, reason: "too-big" };
  return transaction(async (db) => {
    const [row] = await query<{ version: number }>(
      `UPDATE mailings SET version = version + 1, updated_at = now()
       WHERE id = $1 AND version = $2 AND state = 'draft' AND body IS NOT NULL RETURNING version`,
      [id, version],
      db,
    );
    if (!row) return notSaved(id);
    await query(
      "INSERT INTO mailing_attachments (mailing_id, filename, content_type, content) VALUES ($1, $2, $3, $4)",
      [id, file.filename, file.contentType, file.content],
      db,
    );
    return { saved: true, version: row.version };
  });
}

/** Takes a file off a draft at `version`, which counts as a save. */
export async function removeAttachment(id: number, version: number, attachmentId: number): Promise<SaveResult> {
  return transaction(async (db) => {
    const [row] = await query<{ version: number }>(
      `UPDATE mailings SET version = version + 1, updated_at = now()
       WHERE id = $1 AND version = $2 AND state = 'draft' AND body IS NOT NULL RETURNING version`,
      [id, version],
      db,
    );
    if (!row) return notSaved(id);
    await query("DELETE FROM mailing_attachments WHERE id = $1 AND mailing_id = $2", [attachmentId, id], db);
    return { saved: true, version: row.version };
  });
}

/** One of a mailing's files, to open, or undefined for none. */
export async function attachmentFile(
  mailingId: number,
  attachmentId: number,
  audience: "politicians" | "supporters" = "politicians",
): Promise<{ filename: string; contentType: string; content: Buffer } | undefined> {
  const [file] = await query<{ filename: string; contentType: string; content: Buffer }>(
    `SELECT a.filename, a.content_type AS "contentType", a.content FROM mailing_attachments a
     JOIN mailings m ON m.id = a.mailing_id WHERE a.id = $2 AND a.mailing_id = $1 AND m.audience = $3`,
    [mailingId, attachmentId, audience],
  );
  return file;
}

/** A mailing's files, as they're sent. */
export async function attachmentsOf(id: number): Promise<Attachment[]> {
  return query<Attachment>(
    `SELECT filename AS "Name", encode(content, 'base64') AS "Content", content_type AS "ContentType"
     FROM mailing_attachments WHERE mailing_id = $1 ORDER BY id`,
    [id],
  );
}

/** Deletes a draft, which has sent nothing, so isn't kept. Says whether it was. */
export async function deleteDraft(id: number, by: string): Promise<boolean> {
  return transaction(async (db) => {
    const deleted = await query(
      "DELETE FROM mailings WHERE id = $1 AND state = 'draft' AND body IS NOT NULL RETURNING id",
      [id],
      db,
    );
    if (deleted.length) await logChange(by, "delete mailing", { id }, db);
    return deleted.length > 0;
  });
}

/**
 * Deletes the drafts with no subject, letter, file or template that nobody has opened for a day: a WhatsApp
 * broadcast's words are its template's, not its own. Returns how many.
 */
export async function deleteForgottenDrafts(): Promise<number> {
  const drafts = await query<{ id: number; body: unknown }>(
    `SELECT m.id::int AS id, m.body FROM mailings m
     WHERE m.state = 'draft' AND m.body IS NOT NULL AND m.subject = '' AND m.template_id IS NULL
       AND m.opened_at < now() - interval '1 day'
       AND NOT EXISTS (SELECT 1 FROM mailing_attachments a WHERE a.mailing_id = m.id)`,
  );
  const blank = drafts.filter((draft) => isBlankMailing(checkMailingDoc(draft.body)!)).map((draft) => draft.id);
  await query("DELETE FROM mailings WHERE id = ANY($1::bigint[])", [blank]);
  return blank.length;
}

export type ScheduleResult =
  | { scheduled: true }
  | { scheduled: false; problems: ScheduleProblem[] }
  | { scheduled: false; reason: "conflict" | "not-draft" | "gone" };

/** Why draft `id` can't be scheduled at `version`, having locked it in `db`'s transaction; none if it can. */
export async function lockDraft(
  id: number,
  version: number,
  db: Queryable,
  audience?: "supporters",
): Promise<"gone" | "not-draft" | "conflict" | undefined> {
  const [locked] = await query<{ state: MailingState; version: number }>(
    `SELECT state, version FROM mailings WHERE id = $1 AND body IS NOT NULL${audience ? " AND audience = $2" : ""} FOR UPDATE`,
    audience ? [id, audience] : [id],
    db,
  );
  if (!locked) return "gone";
  if (locked.state !== "draft") return "not-draft";
  if (locked.version !== version) return "conflict";
  return undefined;
}

/** Marks locked draft `id` scheduled: with no name of its own, it goes in the name its account has. */
export async function markScheduled(id: number, db: Queryable): Promise<void> {
  await query(
    `UPDATE mailings SET state = 'scheduled', from_name = coalesce(from_name, ''), version = version + 1, updated_at = now()
     WHERE id = $1`,
    [id],
    db,
  );
}

/** Marks scheduled `id` a draft again, its own rows dealt with first. */
export async function markUnscheduled(id: number, db: Queryable): Promise<void> {
  await query("UPDATE mailings SET state = 'draft', version = version + 1, updated_at = now() WHERE id = $1", [id], db);
}

/** Marks `id`, stopped while sending, cancelled, its unsent rows dealt with first. */
export async function markCancelled(id: number, db: Queryable): Promise<void> {
  await query("UPDATE mailings SET state = 'cancelled', updated_at = now() WHERE id = $1", [id], db);
}

/**
 * Schedules a draft at `version`, if nothing stops it: its recipients are
 * fixed, a scheduled PauseAI letter each, keeping the values of its merge
 * fields and the answers they'd given.
 */
export async function scheduleMailing(
  id: number,
  version: number,
  by: string,
  channel = mailingChannel("email"),
): Promise<ScheduleResult> {
  return transaction(async (db) => {
    const refused = await lockDraft(id, version, db);
    if (refused) return { scheduled: false, reason: refused };
    const mailing = (await getWrittenMailing(id))!;
    const [audience, unknown] = await Promise.all([
      politicianAudience(mailing.filter),
      politiciansFilterProblems(mailing.filter),
    ]);
    const problems = scheduleProblems({
      ...mailing,
      recipients: audience.recipients.length,
      lacking: audience.fields.filter((field) => field.lacking).map((field) => field.id),
      unknown,
      sends: Boolean(channel?.sendsMailings),
      connected: Boolean(mailing.sentFrom && (await gmailAccount(mailing.sentFrom))),
    });
    if (problems.length) return { scheduled: false, problems };
    await markScheduled(id, db);
    await query(
      `WITH r AS (SELECT * FROM json_to_recordset($2::json) AS r (id bigint, "values" json, meets json)),
         l AS (INSERT INTO letters (kind, notable_person_id, status) SELECT 'pauseai', r.id, 'scheduled' FROM r
               RETURNING id, notable_person_id)
       INSERT INTO letters_from_pauseai (id, mailing_id, merge_values)
       SELECT l.id, $1, json_build_object('values', r."values", 'meets', r.meets) FROM l JOIN r ON r.id = l.notable_person_id`,
      [id, JSON.stringify(audience.recipients.map((r) => ({ id: r.id, values: r.values, meets: r.meets })))],
      db,
    );
    await logChange(by, "schedule mailing", { id, recipients: audience.recipients.length }, db);
    await watch({ mailing: id }, by, "scheduled", db);
    return { scheduled: true };
  });
}

/**
 * Stops a mailing: a scheduled one becomes a draft again, its recipients
 * let go; one sending sends no more. Says whether it stopped.
 */
export async function stopMailing(id: number, by: string): Promise<boolean> {
  return transaction(async (db) => {
    const [mailing] = await query<{ state: MailingState }>(
      "SELECT state FROM mailings WHERE id = $1 AND body IS NOT NULL FOR UPDATE",
      [id],
      db,
    );
    if (mailing?.state === "scheduled") {
      await query(
        "DELETE FROM letters WHERE id IN (SELECT id FROM letters_from_pauseai WHERE mailing_id = $1)",
        [id],
        db,
      );
      await markUnscheduled(id, db);
    } else if (mailing?.state === "sending") {
      await transition(
        sql`SELECT id FROM letters_from_pauseai WHERE mailing_id = ${id}`,
        ["scheduled"],
        "cancelled",
        {},
        db,
      );
      await markCancelled(id, db);
    } else {
      return false;
    }
    await logChange(by, "stop mailing", { id, was: mailing.state }, db);
    return true;
  });
}

/**
 * Changes when a scheduled mailing goes, to an hour whose run of the sending
 * is still to come. One that was waiting at its old time, as a broadcast
 * does for CiviCRM, isn't at its new: its wait would otherwise count against
 * the days it has to wait then (waitStopsAt). Says whether it did.
 */
export async function rescheduleMailing(id: number, dueAt: Date, by: string): Promise<boolean> {
  if (sendsAt(dueAt) <= now()) return false;
  return transaction(async (db) => {
    const changed = await query(
      `UPDATE mailings SET due_at = $2, waiting_since = NULL, wait_reason = NULL, wait_said = NULL, wait_failure = NULL, updated_at = now()
       WHERE id = $1 AND state = 'scheduled' RETURNING id`,
      [id, dueAt],
      db,
    );
    if (changed.length) await logChange(by, "reschedule mailing", { id, dueAt: dueAt.toISOString() }, db);
    return changed.length > 0;
  });
}

/** One recipient's email of a mailing: its subject, and its letter as HTML and as text. */
export function emailFor(mailing: Pick<WrittenMailing, "subject" | "body">, recipient: MailingRecipientValues) {
  const letter = letterFor(mailing.body, recipient);
  return { subject: mailing.subject, html: toHtml(letter), text: toText(letter) };
}

/**
 * Sends `to`, an address a staff member gave, one recipient's email of a
 * mailing, as that recipient would get it, attachments and all, whatever
 * the recipient's permissions, addressed to the recipient's name at `to`:
 * by the Gmail it's sent from, in its From name or with none the name the
 * Gmail sends as, as the mailing will go, if that's connected; otherwise by Postmark,
 * from the test copy's own name.
 */
export async function sendTestCopy(
  mailing: WrittenMailing,
  recipient: MailingRecipientValues & Pick<PoliticianRecipient, "name">,
  to: string,
): Promise<ChannelResult> {
  const email = emailFor(mailing, recipient);
  const gmail = mailing.sentFrom ? await gmailAccount(mailing.sentFrom) : undefined;
  // From the Gmail, as the mailing will be: in its From name, or with none, the name the Gmail sends as.
  const from = gmail
    ? { name: mailing.fromName || gmail.name, address: gmail.email }
    : { name: mailingsCopy.mailingPages.testFromName, address: to };
  return (gmail ? gmailEmail : postmarkEmail).send(
    { from, to: { name: recipient.name, address: to }, ...email, attachments: await attachmentsOf(mailing.id) },
    "mailing-test",
  );
}

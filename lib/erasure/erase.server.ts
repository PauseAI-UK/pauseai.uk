import "server-only";
import { logChange } from "@/lib/server/audit.server";
import { FROM_A_MAILBOX } from "@/lib/providers";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { gmailAccess } from "@/lib/email/gmail-access.server";
import { lettersInbox } from "@/lib/letters/letters-inbox.server";
import { deleteLetterReply } from "@/lib/server/outside-services/blobs.server";
import { trashGmailMessage } from "@/lib/server/outside-services/gmail.server";
import { deleteOneOffBlobs, eraseOneOffs, eraseRepliesToFormLetters } from "@/lib/letters/one-off-emails.server";
import { eraseFromSavedFilters, withoutDetails } from "@/lib/server/saved-filters.server";
import type { StoredFilter } from "@/lib/stored-filters";
import { now } from "@/lib/now";
import { refreshSupportersList } from "@/lib/supporters/facts.server";
import { problem } from "@/lib/server/problems.server";
import type { EraseLeftover } from "./leftovers";
import { erasureProblems } from "./copy";
import { purposesWhere } from "@/lib/email/purposes";
import { sql, type Sql } from "@/lib/server/sql.server";
import { personalTables } from "./personal-tables";
import { theirs, type Theirs } from "./theirs.server";

// Erasing a supporter, when they ask to be forgotten. What each table holds
// of them, how their rows are found and what becomes of them is in
// PERSONAL_TABLES (./personal-tables.ts), a table each; what is theirs is
// theirs() (./theirs.server.ts), read once, before anything goes. The
// statements for the tables found by an address alone are built from the
// register (byAddress()). The rest are written here, in the order they
// need: each has something of its own, such as an ID kept so that an import
// doesn't copy them back, or a message's blob to delete after. What stays
// is what exists to stop us contacting them. The audit log entry carries the
// supporter's ID and the request's reference, never a name or address.
// Luma's own copy is left for a person to deal with, as is Global's CiviCRM
// of a member (docs/data-protection.md).

export type ErasureResult = {
  lumaUsers: number;
  formEntries: number;
  letters: number;
  /** Their CiviCRM contacts. */
  members: number;
  /** Their proxies on the letters inbox, and the messages of their letters there, trashed. */
  proxies: number;
  messages: number;
  /** One-off emails with their address on, deleted. */
  oneOffs: number;
  /** What couldn't be cleared afterwards: the erasure itself is done. */
  notCleared: EraseLeftover[];
};

/**
 * The statements for the tables whose rows of a supporter are found by an
 * address alone, from the register: each deletes the rows whose column
 * holds one of their email addresses or numbers, or blanks the columns the
 * register names. Not those it keeps. None reads what another leaves, so
 * they run in the register's order.
 */
function byAddress(person: Pick<Theirs, "emails" | "numbers">): Sql[] {
  return personalTables().flatMap(([table, { found, onErasure }]) => {
    if (found.by !== "address") return [];
    const isTheirs = sql.or([
      ...(found.email ? [sql`${sql.raw(found.email)} = ANY(${person.emails}::text[])`] : []),
      ...(found.number ? [sql`${sql.raw(found.number)} = ANY(${person.numbers}::text[])`] : []),
    ]);
    if (onErasure.rows === "deleted") return [sql`DELETE FROM ${sql.raw(table)} WHERE ${isTheirs}`];
    if (onErasure.rows !== "blanked") return [];
    const blanks = onErasure.columns.map((column) => `${column} = NULL`).join(", ");
    return [sql`UPDATE ${sql.raw(table)} SET ${sql.raw(blanks)} WHERE ${isTheirs}`];
  });
}

/**
 * Takes a supporter's details out of who each broadcast that will take no
 * more copies was to: its search and its Near filter, as a saved filter
 * loses them (withoutDetails()). Those are one that has all gone, one staff
 * stopped, and one that stopped itself whose end has passed. A draft, one
 * scheduled or sending, and one that stopped itself and can be set going
 * again (resumeBroadcast() in lib/broadcasts/drafts.server.ts) keep theirs:
 * without its search, a broadcast still to send would go to everyone its
 * other filters find.
 */
async function eraseFromFinishedBroadcasts(person: Theirs, db: Queryable): Promise<void> {
  const withoutTheirs = await withoutDetails(person);
  const finished = await query<{ id: number; filter: StoredFilter }>(
    sql`SELECT id::int AS id, filter FROM mailings
        WHERE audience = 'supporters' AND jsonb_typeof(filter -> 'params') = 'object'
          AND (state = 'sent' OR (state = 'cancelled' AND (NOT gave_up OR ends_at <= ${now()})))
        FOR UPDATE`,
    db,
  );
  for (const { id, filter } of finished) {
    const params = withoutTheirs(filter.params);
    if (params) await query(sql`UPDATE mailings SET filter = ${{ ...filter, params }} WHERE id = ${id}`, db);
  }
}

/**
 * What's left of an event's details once everything in them that is words
 * goes: a provider's reason for a failure, or a bounce's, can quote their
 * address. A number or a flag stays, such as that a send never finished,
 * which the copy's state is read from.
 */
const NUMBERS_AND_FLAGS = sql`(SELECT coalesce(jsonb_object_agg(d.key, d.value), '{}') FROM jsonb_each(e.details) d
  WHERE jsonb_typeof(d.value) IN ('number', 'boolean'))`;

/** Erases supporter `id`, as `by`, under the request's `reference`. Undefined if there's no such supporter. */
export async function eraseSupporter(id: number, reference: string, by: string): Promise<ErasureResult | undefined> {
  return transaction(async (db) => {
    const [supporter] = await query("SELECT 1 FROM supporters WHERE id = $1 FOR UPDATE", [id], db);
    if (!supporter) return undefined;
    // First, while their records and links still say what is theirs.
    const person = await theirs(db, id);
    const emails = sql`${person.emails}::text[]`;
    const numbers = sql`${person.numbers}::text[]`;
    const entries = sql`${person.entries}::bigint[]`;
    const lettersOfTheirs = sql`(SELECT id FROM letters_from_supporters WHERE entry_id = ANY(${entries}))`;
    const copiesOfTheirs = sql`(SELECT id FROM broadcast_messages WHERE supporter_id = ${id})`;
    await eraseFromSavedFilters(person, by, db);
    await eraseFromFinishedBroadcasts(person, db);
    // Every number they gave, hashed, so that a WhatsApp group's next upload doesn't bring them back.
    await query(
      sql`INSERT INTO whatsapp_erased (number_hash)
          SELECT DISTINCT whatsapp_number_hash(number) FROM unnest(${numbers}) number ON CONFLICT DO NOTHING`,
      db,
    );
    // Every email they gave, hashed, so that a bulk upload doesn't bring them back.
    await query(
      sql`INSERT INTO email_erased (email_hash)
          SELECT DISTINCT email_hash(email) FROM unnest(${emails}) email ON CONFLICT DO NOTHING`,
      db,
    );
    // Their replies to broadcasts, and with them our answers, whose messages go after, a text's kept only here.
    // Before their copies lose their supporter, which finds the replies to them. A reply to a copy that a merge
    // of two supporters took from them (merge_supporters_by_phone()) is found by who it's from.
    const replies = await query<{ blobKey: string }>(
      sql`WITH gone AS (
            DELETE FROM broadcast_replies
            WHERE message_id IN ${copiesOfTheirs} OR from_address = ANY(${emails}) OR from_address = ANY(${numbers})
            RETURNING blob_key)
          SELECT blob_key AS "blobKey" FROM gone WHERE blob_key IS NOT NULL`,
      db,
    );
    // What became of each copy they were sent keeps what happened and when, without anything in its details that
    // is words (NUMBERS_AND_FLAGS). Before their copies lose their supporter.
    const sendsOfTheirCopies = sql`(SELECT id FROM sends WHERE broadcast_message_id IN ${copiesOfTheirs})`;
    for (const statement of [
      sql`UPDATE broadcast_message_events e SET details = ${NUMBERS_AND_FLAGS} WHERE e.message_id IN ${copiesOfTheirs}`,
      sql`UPDATE send_events e SET details = ${NUMBERS_AND_FLAGS} WHERE e.send_id IN ${sendsOfTheirCopies}`,
      // Each copy's send stays, as what became of it does, without their address or what its subject says of them.
      sql`UPDATE email_sends SET subject = NULL WHERE send_id IN ${sendsOfTheirCopies}`,
      sql`UPDATE sends SET address = NULL WHERE id IN ${sendsOfTheirCopies}`,
    ]) {
      await query(statement, db);
    }
    // What's kept under an address or number of theirs: their links and yeses on the contact preferences page,
    // that a number isn't on WhatsApp, their place in the WhatsApp waiting room, and the sender and subject of
    // their mail that matched no politician.
    for (const statement of byAddress(person)) await query(statement, db);
    // What CiviCRM has answered of what we sent it for them. Not an opt-out still to go, which stays.
    await query(
      sql`DELETE FROM civicrm_updates
          WHERE status IS NOT NULL AND (email = ANY(${emails}) OR phone = ANY(${numbers}))`,
      db,
    );
    const proxyIds = (
      await query<{ id: number }>(
        sql`SELECT DISTINCT proxy_id::int AS id FROM letters_from_supporters
            WHERE entry_id = ANY(${entries}) AND proxy_id IS NOT NULL`,
        db,
      )
    ).map((row) => row.id);
    // The letters inbox's mail of their letters, every message both ways and what we sent, to trash after.
    const mail = await query<{ blobKey: string | null; gmailId: string }>(
      sql`SELECT r.blob_key AS "blobKey", r.gmail_message_id AS "gmailId" FROM letter_replies r
            JOIN letters_from_supporters s ON s.id = r.letter_id
          WHERE s.entry_id = ANY(${entries}) AND s.proxy_id IS NOT NULL
          UNION ALL SELECT NULL, e.message_id FROM sends e JOIN letters_from_supporters s ON s.id = e.letter_id
          WHERE s.entry_id = ANY(${entries}) AND s.proxy_id IS NOT NULL AND e.outcome = 'sent' AND e.provider = ANY(${FROM_A_MAILBOX}::text[])`,
      db,
    );
    // A letter's row stays, as a record it went to that MP, without what could say who wrote it. While the
    // letters are still here to find their sends by: deleting a letter takes it off each of its sends.
    await query(
      sql`UPDATE email_sends SET subject = NULL
          WHERE send_id IN (SELECT id FROM sends WHERE letter_id IN ${lettersOfTheirs})`,
      db,
    );
    await query(sql`UPDATE sends SET from_address = NULL WHERE letter_id IN ${lettersOfTheirs}`, db);
    const oneOffs = await eraseOneOffs(person.emails, db);
    const formLetterReplies = await eraseRepliesToFormLetters(person.entries, db);
    await query(
      sql`DELETE FROM sends WHERE purpose IN ('letter-copy', 'relay', 'supporter-notice')
          AND letter_id IN ${lettersOfTheirs}`,
      db,
    );
    // Their letters, then the entries and the proxies the letters name.
    const letters = await query<{ id: number }>(
      sql`DELETE FROM letters WHERE id IN ${lettersOfTheirs} RETURNING id::int AS id`,
      db,
    );
    await query(sql`DELETE FROM form_entries WHERE id = ANY(${entries})`, db);
    // Their proxies: mail to one now is not understood.
    const proxies = await query(sql`DELETE FROM proxies WHERE id = ANY(${proxyIds}::bigint[]) RETURNING id`, db);
    // The replies forwarded to them, found as sends to their address with no letter. That finds theirs only now
    // their letters are deleted, which takes the letter off each of its sends (sends.letter_id is ON DELETE
    // SET NULL). A reply's copy to the shared inbox has no letter now either, and stays: its address isn't theirs.
    await query(
      sql`DELETE FROM sends WHERE purpose = 'forwarded-reply' AND letter_id IS NULL AND address = ANY(${emails})`,
      db,
    );
    // What we sent them ourselves, to an address or number of theirs, isn't kept in the log of sends
    // (erasedByAddress, lib/email/purposes.ts), but for a broadcast's copies, whose sends lost their address above.
    await query(
      sql`DELETE FROM sends WHERE purpose = ANY(${purposesWhere("erasedByAddress")}::text[])
          AND (address = ANY(${emails}) OR address = ANY(${numbers}))`,
      db,
    );
    // Their CiviCRM contacts, linked or by any of their addresses, kept in civicrm_erased.
    const members = await query(
      sql`WITH theirs AS (
            DELETE FROM civicrm_contacts c
            WHERE c.contact_id = ANY(${person.members}::bigint[]) OR c.email = ANY(${emails})
            RETURNING contact_id),
          kept AS (INSERT INTO civicrm_erased (contact_id) SELECT contact_id FROM theirs ON CONFLICT DO NOTHING)
          SELECT contact_id FROM theirs`,
      db,
    );
    const lumaUsers = sql`${person.lumaUsers}::text[]`;
    await query(sql`INSERT INTO luma_erased (user_id) SELECT unnest(${lumaUsers}) ON CONFLICT DO NOTHING`, db);
    await query(sql`DELETE FROM luma_people WHERE user_id = ANY(${lumaUsers})`, db);
    // A message they were sent keeps only that it was; one still to go won't, as they've no permission now. After
    // everything that finds their copies by their supporter.
    await query(
      sql`UPDATE broadcast_messages SET supporter_id = NULL, address = NULL, merge_values = NULL,
            status = CASE status WHEN 'scheduled' THEN 'skipped' ELSE status END,
            skip_reason = CASE status WHEN 'scheduled' THEN 'no-permission' ELSE skip_reason END
          WHERE supporter_id = ${id}`,
      db,
    );
    await query("DELETE FROM supporters WHERE id = $1", [id], db);
    // Off the list now, not at the next import.
    await refreshSupportersList(db);
    const result: Omit<ErasureResult, "notCleared"> = {
      lumaUsers: person.lumaUsers.length,
      formEntries: person.entries.length,
      letters: letters.length,
      members: members.length,
      proxies: proxies.length,
      messages: mail.length,
      oneOffs: oneOffs.length,
    };
    await logChange(by, "erase supporter", { id, reference, ...result }, db);
    return { result, mail, blobs: [...oneOffs, ...formLetterReplies], replies: replies.map((row) => row.blobKey) };
  }).then(async (erased) => {
    if (!erased) return undefined;
    const notCleared = [
      ...(await leftOver("mail", () => clearMail(erased.mail))),
      ...(await leftOver("oneOffs", () => deleteOneOffBlobs(erased.blobs))),
      ...(await leftOver("replies", async () => {
        for (const key of erased.replies) await deleteLetterReply(key);
      })),
    ];
    return { ...erased.result, notCleared };
  });
}

/**
 * Does a clean-up after an erasure. A failure is reported, not thrown, and
 * named for whoever erased: the erasure itself is done.
 */
async function leftOver(what: EraseLeftover, clear: () => Promise<void>): Promise<EraseLeftover[]> {
  try {
    await clear();
    return [];
  } catch (error) {
    problem(erasureProblems.notCleared({ what }), error);
    return [what];
  }
}

/**
 * Deletes the kept messages of erased letters from Netlify Blobs, and
 * moves them and what we sent in the letters inbox to Trash, which Gmail
 * empties after 30 days.
 */
async function clearMail(mail: { blobKey: string | null; gmailId: string }[]): Promise<void> {
  if (!mail.length) return;
  for (const { blobKey } of mail) if (blobKey) await deleteLetterReply(blobKey);
  const token = await gmailAccess(lettersInbox()!);
  for (const { gmailId } of mail) await trashGmailMessage(token, gmailId);
}

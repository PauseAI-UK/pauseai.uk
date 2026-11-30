import { INVITED } from "./asks";

// Who has been asked, in SQL, for the queries that find or count them: by a
// letter, or by staff marking them (INVITED, lib/asks/asks.ts). Someone is
// invited while they've been asked either way and have no answer.

/**
 * A letter's statuses (lib/letters/status.ts) that put its ask to its
 * politician: it arrived, may have, or is on its way. Not one that bounced,
 * or was refused, stopped or skipped, which never reached them.
 */
export const ASKING_STATUSES = ["queued", "scheduled", "sending", "sent", "uncertain", "spam_complaint"] as const;

/**
 * The letters that put an ask to someone, a row each: who (`id`), which ask
 * (`ask`) and when (`at`). A supporter's letter puts its campaign's ask, and
 * one of ours its mailing's. `only` narrows them, by the letter `l`, such as
 * to one person's.
 */
export function askingLetters(only: string): string {
  return `SELECT l.notable_person_id AS id, coalesce(c.ask, m.ask) AS ask, coalesce(l.sent_at, l.created_at) AS at
    FROM letters l
      LEFT JOIN letters_from_supporters ls ON ls.id = l.id LEFT JOIN campaigns c ON c.slug = ls.campaign
      LEFT JOIN letters_from_pauseai lp ON lp.id = l.id LEFT JOIN mailings m ON m.id = lp.mailing_id
    WHERE l.status IN (${ASKING_STATUSES.map((status) => `'${status}'`).join(", ")})
      AND coalesce(c.ask, m.ask) IS NOT NULL AND ${only}`;
}

/**
 * Where people stand on the asks they were asked, a row each: who (`id`),
 * which ask (`ask`), and what's recorded for them (`status`), or INVITED
 * for one a letter put it to with nothing recorded. Someone with no row
 * for an ask was never asked. A person's letters may put an ask more than
 * once, so a row may repeat. `person` narrows them, given the column of
 * each row's person, such as to one person's or a page's. The politicians
 * list's Ask filter finds people by it, an ask's count of those invited
 * counts by it, and the letters' parts read it for each reader
 * (lib/mailings/doc.ts), so none of them can disagree.
 */
export function standings(person: (column: string) => string): string {
  return `SELECT s.notable_person_id AS id, s.ask, s.status FROM ask_statuses s WHERE ${person("s.notable_person_id")}
    UNION ALL SELECT w.id, w.ask, '${INVITED}' FROM (${askingLetters(person("l.notable_person_id"))}) w
    WHERE NOT EXISTS (SELECT 1 FROM ask_statuses a WHERE a.notable_person_id = w.id AND a.ask = w.ask)`;
}

/** Whether the status in `column` (ask_statuses.status) is an answer, in SQL: any but INVITED. */
export function answerSql(column: string): string {
  return `${column} <> '${INVITED}'`;
}

// How a copy of something sent to many went: a broadcast's copy to a
// supporter, or a letter to a politician (docs/concepts/letters.md, "How a
// copy went"). Each copy is in one state, which gives its tag, its colour and
// the count it's in. A broadcast works its states out in
// lib/broadcasts/pages.server.ts; a letter's are here, as its tag needs them
// wherever it's shown.

import { answerSql } from "@/lib/asks/invited";
import { statusIn } from "./status";

/** A state's colour: red bad, amber sad, green good, blue for staff to do; none for normal, grey. */
export type StateTone = "red" | "amber" | "green" | "blue";

/**
 * Every state a copy is counted in: a letter's (LETTER_STATES), and a
 * broadcast's copy's (COPY_STATES in lib/broadcasts/copy-states.server.ts),
 * whose pages pass their states here, so a state of theirs not here is a
 * type error.
 */
export type CountedState = CountedLetterState | "opted-out" | "read" | "delivered" | "held" | "to-go";

/** Every state a copy's tag can say: one counted, or a letter still to go, or a broadcast's copy not yet sending. */
export type TaggedState = CountedState | LetterState;

/** Every state's colour, a broadcast's copy's and a letter's; one not here is grey. */
export const STATE_TONES: Partial<Record<TaggedState, StateTone>> = {
  look: "blue",
  "opted-out": "red",
  spam: "red",
  error: "red",
  unreached: "amber",
  answered: "green",
  replied: "green",
  read: "green",
  delivered: "green",
};

/** The states of those that didn't go. */
export const DIDNT_GO = new Set(["error", "unreached", "not-sent"]);

/** The states of a broadcast's copies still to go: delayed, or waiting their turn. */
export const STILL_TO_GO = new Set(["held", "to-go"]);

/** Why a mailing skipped a recipient: their address blocked, out of office, or in office with no address. */
export type SkipReason = "blocked" | "left-office" | "no-email";

/**
 * A letter's states, each counted, the first that applies: a reply waits
 * for staff (MAILING_TO_CHECK, CAMPAIGN_TO_CHECK); the office marked
 * it as spam; something broke (Gmail or Postmark refused it, or its send cut
 * off, so it may or may not have gone); it didn't reach them (it bounced);
 * not sent, as expected (no address, left office, address already blocked,
 * we stopped the mailing); their answer to its ask is recorded; they
 * replied; sent, saying so when only an automatic reply came back. A letter still to go is queued, scheduled or sending, and in
 * no count.
 */
export const LETTER_STATES = ["look", "spam", "error", "unreached", "not-sent", "answered", "replied", "sent"] as const;
export type CountedLetterState = (typeof LETTER_STATES)[number];
export type LetterState = CountedLetterState | "queued" | "scheduled" | "sending";

/** Where a letter stands (LETTER_STATES), and why, where that state has one. */
export function letterState({
  status,
  skipReason,
  answered,
  replied,
  toCheck = false,
  autoReplied,
  sentBy,
}: {
  status: string;
  skipReason?: SkipReason | null;
  answered: boolean;
  replied: boolean;
  /** A reply waits for staff (MAILING_TO_CHECK, CAMPAIGN_TO_CHECK). */
  toCheck?: boolean;
  /** Whether only an automatic reply came back, which is no reply. */
  autoReplied?: boolean;
  /** What sends it, to say what refused one that failed; unknown for a supporter's. */
  sentBy?: string | null;
}): { state: LetterState; why: string | null } {
  if (status === "queued" || status === "scheduled" || status === "sending") return { state: status, why: null };
  if (toCheck) return { state: "look", why: null };
  if (status === "spam_complaint") return { state: "spam", why: null };
  if (status === "uncertain") return { state: "error", why: "unfinished" };
  if (status === "not_sent") return { state: "error", why: sentBy ?? null };
  if (status === "bounced") return { state: "unreached", why: "bounced" };
  if (status === "cancelled") return { state: "not-sent", why: "cancelled" };
  if (status === "skipped") return { state: "not-sent", why: skipReason ?? null };
  if (answered) return { state: "answered", why: null };
  if (replied) return { state: "replied", why: null };
  return { state: "sent", why: autoReplied ? "auto-reply" : null };
}

/**
 * letterState in SQL, of the letter `l`, `answered` its condition for its
 * politician having answered the ask and `toCheck` for a reply waiting for
 * staff: for counting letters by state, and listing those in one.
 */
export function letterStateSql(answered: string, toCheck = "false"): string {
  return `CASE
    WHEN l.status IN ('queued', 'scheduled', 'sending') THEN l.status
    WHEN ${toCheck} THEN 'look'
    WHEN l.status = 'spam_complaint' THEN 'spam'
    WHEN ${statusIn("l.status", ["uncertain", "not_sent"])} THEN 'error'
    WHEN l.status = 'bounced' THEN 'unreached'
    WHEN ${statusIn("l.status", ["cancelled", "skipped"])} THEN 'not-sent'
    WHEN ${answered} THEN 'answered'
    WHEN l.replied_at IS NOT NULL THEN 'replied'
    ELSE 'sent' END`;
}

/** Whether the politician of a campaign `c`'s letter `l` has answered its ask, in SQL. */
export const CAMPAIGN_ANSWERED = `EXISTS (SELECT 1 FROM ask_statuses st
  WHERE st.notable_person_id = l.notable_person_id AND st.ask = c.ask AND ${answerSql("st.status")})`;

/**
 * Whether reply `r` to a letter, a mailing's or a campaign's, in SQL, waits
 * for staff: the politician's side's, not automatic (an 'auto_reply' event
 * names it), and nothing at or after it deals with it: a message of ours in
 * the thread, Nothing to do pressed on it or a later reply, or a staff
 * member setting the politician's answer to the mailing's or campaign's
 * ask, `ask`, since it came. An import setting the answer names no staff
 * member, so doesn't count, and with no ask only the first two can.
 */
export const replyToCheck = (ask: string) => `NOT r.from_us AND NOT r.from_supporter
  AND NOT EXISTS (SELECT 1 FROM letter_events e WHERE e.letter_id = r.letter_id AND e.status = 'auto_reply'
    AND e.details->>'gmailMessageId' = r.gmail_message_id)
  AND NOT EXISTS (SELECT 1 FROM letter_replies d WHERE d.letter_id = r.letter_id AND (d.at, d.id) >= (r.at, r.id)
    AND (d.from_us OR d.dealt_at IS NOT NULL))
  AND NOT EXISTS (SELECT 1 FROM ask_statuses s JOIN letters sl ON sl.notable_person_id = s.notable_person_id
    WHERE sl.id = r.letter_id AND s.ask = ${ask} AND s.updated_at >= r.at AND s.updated_by LIKE '%@%')`;

/** Whether a mailing `m`'s letter `l` has a reply waiting for staff (replyToCheck), in SQL. */
export const MAILING_TO_CHECK = `EXISTS (SELECT 1 FROM letter_replies r WHERE r.letter_id = l.id AND ${replyToCheck("m.ask")})`;

/** Whether a campaign `c`'s letter `l` has a reply waiting for staff (replyToCheck), in SQL. */
export const CAMPAIGN_TO_CHECK = `EXISTS (SELECT 1 FROM letter_replies r WHERE r.letter_id = l.id AND ${replyToCheck("c.ask")})`;

/** A campaign `c`'s letter `l`'s state (letterStateSql). */
export const CAMPAIGN_LETTER_STATE = letterStateSql(CAMPAIGN_ANSWERED, CAMPAIGN_TO_CHECK);

/** Whether the politician of a mailing `m`'s letter `l` has answered the mailing's ask, in SQL. */
export const MAILING_ANSWERED = `EXISTS (SELECT 1 FROM ask_statuses st
  WHERE st.notable_person_id = l.notable_person_id AND st.ask = m.ask AND ${answerSql("st.status")})`;

/** A mailing `m`'s letter `l`'s state (letterStateSql). */
export const MAILING_LETTER_STATE = letterStateSql(MAILING_ANSWERED, MAILING_TO_CHECK);

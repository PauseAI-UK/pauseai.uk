import "server-only";
import { checkMailingDoc, type MailingRecipientValues } from "./doc";
import { IN_FLIGHT, statusIn } from "@/lib/letters/status";
import { now } from "@/lib/now";
import { logChange } from "@/lib/server/audit.server";
import { query } from "@/lib/server/db.server";
import { isBlocked, sentBy } from "@/lib/email/email.server";
import { gmailAccount } from "@/lib/email/gmail-accounts.server";
import { GMAIL_SEND_GAP_MS } from "@/lib/server/outside-services/gmail.server";
import { sendLetterVia, transition, transitionReading } from "@/lib/letters/lifecycle.server";
import { attachmentsOf, emailFor } from "./drafts.server";
import { mailingChannel } from "./channels.server";
import { paced, type MailingChannel } from "@/lib/letters/channels.server";
import type { SkipReason } from "@/lib/letters/copy-states";
import { sql } from "@/lib/server/sql.server";
import { mailingProblems } from "./copy";
import { staffAccount } from "@/lib/problems";
import { problem } from "@/lib/server/problems.server";

// Sending the mailings that are due: the send-mailings job starts each
// scheduled one whose time has come, then sends its letters one at a
// time, at Gmail's pace, marking each as it goes, so a run that stops
// partway is taken up by the next. Each letter is checked again just
// before it goes: a politician who has left office, or whose address has
// been blocked since, is skipped, and the letter says why. Only mailings to
// politicians: a message to supporters goes by its own channel, and this
// job would otherwise find it has no letters and call it sent.

/**
 * Reports `letters`, letters of mailings that a run has just marked
 * uncertain (uncertainLetters in lib/letters/sending.server.ts, which is
 * handed this), as a problem of the run for each mailbox their mailings go
 * from, naming them, so staff are told to look in its Sent mail.
 */
export async function reportUncertain(letters: number[]): Promise<void> {
  const byMailbox = await query<{ account: string; letters: number[] }>(
    `SELECT m.sent_from AS account, array_agg(p.id::int ORDER BY p.id) AS letters
     FROM letters_from_pauseai p JOIN mailings m ON m.id = p.mailing_id
     WHERE p.id = ANY($1::bigint[]) GROUP BY m.sent_from ORDER BY m.sent_from`,
    [letters],
  );
  for (const mailbox of byMailbox) {
    problem(mailingProblems.lettersUncertain({ letters: mailbox.letters, account: staffAccount(mailbox.account) }));
  }
}

/** Who the audit log says started a mailing. */
const JOB = "send-mailings";

/** Starts every scheduled mailing that's due. Returns their IDs. */
export async function startDueMailings(): Promise<number[]> {
  const started = await query<{ id: number }>(
    `UPDATE mailings SET state = 'sending', updated_at = now()
     WHERE state = 'scheduled' AND audience = 'politicians' AND due_at <= $1 RETURNING id::int AS id`,
    [now()],
  );
  for (const { id } of started) await logChange(JOB, "start mailing", { id });
  return started.map(({ id }) => id).sort((a, b) => a - b);
}

/** What a run of sending did, and what's left: letters still to go, and whether an account has reached its limit for the day. */
export type SendingRun = { sent: number; skipped: number; failed: number; left: number; waiting: string[] };

type Mailing = { id: number; subject: string; body: unknown; sentFrom: string; fromName: string };

type Letter = {
  id: number;
  name: string;
  email: string | null;
  inOffice: boolean;
  mergeValues: MailingRecipientValues;
};

/** Takes the next letter of a mailing to send, marking it sending, so no other run sends it too. */
async function nextLetter(mailingId: number): Promise<Letter | undefined> {
  const [letter] = await transitionReading<Letter>(
    sql`SELECT l.id FROM letters l JOIN letters_from_pauseai p USING (id)
        WHERE p.mailing_id = ${mailingId} AND l.status = 'scheduled' ORDER BY l.id LIMIT 1 FOR UPDATE SKIP LOCKED`,
    ["scheduled"],
    "sending",
    { stamp: "taken_at" },
    sql`SELECT l.id::int AS id, n.name, n.email, n.status = 'in_office' AS "inOffice", p.merge_values AS "mergeValues"
        FROM moved JOIN letters l USING (id) JOIN letters_from_pauseai p USING (id) JOIN notable_people n ON n.id = l.notable_person_id`,
  );
  return letter;
}

async function skip(letterId: number, reason: SkipReason): Promise<void> {
  await query("UPDATE letters_from_pauseai SET skip_reason = $2 WHERE id = $1", [letterId, reason]);
  await transition(letterId, ["sending"], "skipped", { event: "skipped", details: { reason } });
}

/** Marks every mailing sending with no letter left to send as sent. */
async function finishMailings(): Promise<void> {
  const finished = await query<{ id: number }>(
    `UPDATE mailings m SET state = 'sent', updated_at = now() WHERE m.state = 'sending' AND m.audience = 'politicians' AND NOT EXISTS (
       SELECT 1 FROM letters_from_pauseai p JOIN letters l USING (id)
       WHERE p.mailing_id = m.id AND ${statusIn("l.status", IN_FLIGHT)})
     RETURNING m.id::int AS id`,
  );
  for (const { id } of finished) await logChange(JOB, "finish mailing", { id });
}

/** Letters of mailings being sent still to go. */
async function lettersLeft(): Promise<number> {
  const [{ left }] = await query<{ left: number }>(
    `SELECT count(*)::int AS left FROM letters l JOIN letters_from_pauseai p USING (id) JOIN mailings m ON m.id = p.mailing_id
     WHERE m.state = 'sending' AND l.status = 'scheduled'`,
  );
  return left;
}

/**
 * What became of a mailing's letter that didn't go: `skipped`, with its
 * reason; `failed`, as Gmail refused it; `waiting` for the next run, as
 * Gmail can't send for now; `put-back` to go next run, as something went
 * wrong before it went; or `left` sending, as its send broke off with no
 * answer, so it may have gone.
 */
type Unsent = { sent: false; became: "skipped" | "failed" | "waiting" | "put-back" | "left" };

/** A letter skipped, with why. */
async function skipped(letterId: number, reason: SkipReason): Promise<Unsent> {
  await skip(letterId, reason);
  return { sent: false, became: "skipped" };
}

/** A letter back to go next run, as it never went. */
async function backToGo(letterId: number, became: "waiting" | "put-back"): Promise<Unsent> {
  await transition(letterId, ["sending"], "scheduled");
  return { sent: false, became };
}

/** A letter not sent, as its channel refused it, with what the channel said, for its history. */
async function notSent(letterId: number, detail?: string): Promise<Unsent> {
  await transition(letterId, ["sending"], "not_sent", { event: "failed", details: { detail } });
  return { sent: false, became: "failed" };
}

/**
 * Counts in `run` what became of a letter from `account` that didn't go,
 * and says whether its mailing's next letter goes now: not once Gmail can't
 * send for now, when the account's letters wait, nor once something went
 * wrong before a letter went.
 */
function counted(run: SendingRun, became: Unsent["became"], account: string): boolean {
  switch (became) {
    case "skipped":
      run.skipped++;
      return true;
    case "failed":
    // One that may have gone counts as failed, as nothing says it went.
    case "left":
      run.failed++;
      return true;
    case "waiting":
      run.waiting.push(account);
      return false;
    case "put-back":
      return false;
  }
}

/**
 * Sends the letters of the mailings being sent, oldest due first, one at a
 * time, `gap` apart, until there are none or it's `until` (a time in ms).
 * An account at its daily limit, or no longer connected, or one Gmail
 * answers can't send for now, sends no more this run: its letters wait
 * for the next.
 */
export async function sendDueLetters({
  until,
  gap = GMAIL_SEND_GAP_MS,
  channel = mailingChannel("email")!,
}: {
  until: number;
  gap?: number;
  channel?: MailingChannel;
}): Promise<SendingRun> {
  const run: SendingRun = { sent: 0, skipped: 0, failed: 0, left: 0, waiting: [] };
  const pacedChannel = paced(channel, gap);
  const mailings = await query<Mailing>(
    // In its From name, or with none the name its Gmail sends as, written into the From line: whether
    // Gmail would fill in a name left out isn't documented, so none is left to it.
    `SELECT m.id::int AS id, m.subject, m.body, m.sent_from AS "sentFrom",
       coalesce(nullif(m.from_name, ''), a.gmail_name, '') AS "fromName"
     FROM mailings m LEFT JOIN staff_accounts a ON a.email = m.sent_from
     WHERE m.state = 'sending' AND m.audience = 'politicians' ORDER BY m.due_at, m.id`,
  );
  for (const mailing of mailings) {
    if (run.waiting.includes(mailing.sentFrom)) continue;
    const body = checkMailingDoc(mailing.body)!;
    const attachments = await attachmentsOf(mailing.id);
    while (Date.now() + gap < until) {
      const account = await gmailAccount(mailing.sentFrom);
      if (!account || (await channel.remainingToday(mailing.sentFrom))! <= 0) {
        run.waiting.push(mailing.sentFrom);
        break;
      }
      const letter = await nextLetter(mailing.id);
      if (!letter) break;
      const to = letter.email;
      const result = await sendLetterVia<Unsent>(pacedChannel, {
        id: letter.id,
        problems: {
          notSentYet: mailingProblems.letterNotSentYet({ letter: letter.id }),
          sentUnrecorded: mailingProblems.letterSentUnrecorded({ letter: letter.id }),
          mayHaveGone: mailingProblems.letterMayHaveGone({ letter: letter.id }),
        },
        // It never went: back to go next run, and the rest of this mailing with it.
        putBack: () => backToGo(letter.id, "put-back"),
        // It stays sending, for uncertainLetters to mark uncertain, and the rest go on.
        mayHaveGone: () => ({ sent: false, became: "left" }),
        read: async () => ({
          purpose: "mailing",
          held: async () => {
            if (!letter.inOffice) return skipped(letter.id, "left-office");
            if (!to) return skipped(letter.id, "no-email");
            if (await isBlocked(to)) return skipped(letter.id, "blocked");
            return undefined;
          },
          message: async () => ({
            from: { name: mailing.fromName, address: mailing.sentFrom },
            to: { name: letter.name, address: to! },
            ...emailFor({ subject: mailing.subject, body }, letter.mergeValues),
            attachments,
            letterId: letter.id,
          }),
          sentDetails: (sent) => ({
            from: mailing.sentFrom,
            to,
            messageId: sent.messageId,
            threadId: sent.threadId,
            // A mailing's letter goes from its mailing's Gmail.
            ...sentBy({ name: "gmail", account: mailing.sentFrom }),
          }),
          unsent: (result) => {
            switch (result.why) {
              case "blocked":
                return skipped(letter.id, "blocked");
              // Gmail can't send for now: it waits for the next run, as the rest from its account do.
              case "later":
                return backToGo(letter.id, "waiting");
              // Gmail's own words, for the letter's history.
              case "refused":
                return notSent(letter.id, result.detail);
              // A text's, which no channel a mailing goes by says.
              case "unreachable":
              case "stopped":
              case "held":
                return notSent(letter.id);
            }
          },
        }),
      });
      // One that went counts as sent though it couldn't be marked so: it stays sending, so it isn't sent twice.
      if (result.sent) run.sent++;
      else if (!counted(run, result.became, mailing.sentFrom)) break;
    }
  }
  await finishMailings();
  return { ...run, left: await lettersLeft() };
}

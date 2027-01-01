import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { bareAddress } from "@/lib/email-parsing/addresses";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { newMessageId } from "@/lib/server/mime.server";
import { GmailError, gmailMessageId, sendGmail, sendRawGmail } from "@/lib/server/outside-services/gmail.server";
import {
  PostmarkError,
  sendEmail,
  unsuppress,
  type Email,
  type PostmarkStream,
} from "@/lib/server/outside-services/postmark.server";
import { bounceProvider, type ProviderOf } from "@/lib/providers";
import { now } from "@/lib/now";
import { plainAsHtml } from "./plain-email-html";
import { describeError, problem } from "@/lib/server/problems.server";
import { emailProblems } from "./copy";
import { type Purpose, purposesWhere } from "./purposes";
import type { SendOutcome } from "./send-outcomes";
import { staffAccount } from "@/lib/problems";

// Every email the site sends goes through sendWith(), whatever it's for:
// most by send() (sending.server.ts), staff's notifications by emailNotification()
// (notifications.server.ts). A bounce or complaint is about an address, not about
// the email that found it out: once an address hard-bounces or complains,
// nothing is sent to it again until staff unblock it. It goes by Postmark
// (lib/server/outside-services/postmark.server.ts), whose webhooks become a
// DeliveryProblem, or by a staff member's connected Gmail (gmail.server.ts there),
// whose bounces are read from the mailbox (gmail-reading.server.ts). This module is
// the bottom of the email code, so it imports none of the modules that send
// through it.

export type { Purpose } from "./purposes";

/** What sends an email: Postmark, or a staff member's connected Gmail, as that account. */
export type Backend = { name: "postmark" } | { name: "gmail"; account: string };

export type SendOptions = {
  backend?: Backend;
  /** The connected Gmail account a mailing goes from, whichever backend sends it, to count against its daily limit. */
  sender?: string;
  /** The Message-ID to send it with, so replies can be matched to it; Gmail's sends always have one. */
  messageId?: string;
  /**
   * By Gmail, the whole message to send in place of one made from the
   * email's fields, given the Message-ID and date it goes with: a relay
   * (lib/letters/relays.server.ts). The email's To still says whom it's to.
   */
  raw?: (messageId: string, date: Date) => Buffer;
  /** By Gmail, the thread in the sending mailbox it joins, as an answer to a message there does. */
  threadId?: string;
  /** By Postmark, the stream it goes on: the broadcast one for a broadcast's copy. */
  stream?: PostmarkStream;
  /** The copy of a broadcast it is, kept with the try. */
  copyId?: number;
  /**
   * Whether it's about something the person signed up to, whatever its
   * purpose, so it goes even to an address with "Do not email", as
   * TRANSACTIONAL's do: an event message's copy, to someone going.
   */
  transactional?: boolean;
};

/**
 * What an email that didn't go came to, which is what says whether it may
 * be tried again:
 *
 * - `blocked`: its address is on the blocked list or has "Do not email", so
 *   nothing was asked of the provider, or the provider had suppressed it. It
 *   never goes while that lasts.
 * - `refused`: the provider answered that it won't take this email, for the
 *   email's own sake. The same email would be refused again.
 * - `later`: nothing went, for a reason that isn't the email's, so a later
 *   try may go, and the account's next email would fail the same way now.
 *   The provider answered that the account can't send, or something went
 *   wrong before the email was handed over. `fixNeeded` says whether that
 *   lasts till someone fixes the account, as its credentials refused or
 *   Gmail's access revoked do, or passes by itself, as a sending limit or
 *   an outage does.
 * - `may-have-gone`: the send broke off with no answer once the email was
 *   handed over, so the provider may have taken it. It must never be sent
 *   again: a person checks.
 *
 * `detail` is what the provider said, or what went wrong before it was
 * asked. Whatever reads one handles each of them, in a switch with no
 * default, so that a new one is a type error at every place that has to
 * say what it does about it.
 */
export type UnsentEmail =
  | { why: "blocked" }
  | { why: "refused"; detail: string }
  | { why: "later"; fixNeeded: boolean; detail: string }
  | { why: "may-have-gone" };

/** A send, with the provider's ID for it and what it went with; or what became of one that didn't go (UnsentEmail). */
export type SendResult =
  | { sent: true; id: string; messageId: string | null; threadId: string | null; backend: Backend }
  | ({ sent: false } & UnsentEmail);

/**
 * What sent an email, as the event about it in a letter's history records
 * it: the backend, and for Gmail the account. Kept with the event, so each
 * says what sent its own email, however emails are sent later.
 */
export function sentBy(backend: Backend): { backend: Backend["name"]; account?: string } {
  return backend.name === "gmail" ? { backend: "gmail", account: backend.account } : { backend: backend.name };
}

/** A bounce or spam complaint, as any provider reports it. */
/** What can block an address: a provider's bounce or complaint, or a hold in CiviCRM (lib/jobs/civicrm-import.server.ts). */
export type ProblemKind = DeliveryProblem["kind"] | "hold";

export type DeliveryProblem = {
  address: string;
  /** The email it was about, if the provider said. */
  messageId: string | null;
  /** A hard bounce or complaint blocks the address. */
  kind: "hard" | "soft" | "complaint";
  /** The provider's own words. */
  reason: string;
  /** Whether the provider will send to the address again if asked. */
  canReset: boolean;
  details?: object;
  /** The bounce's own message, when it was read from a Gmail mailbox rather than reported by Postmark. */
  gmailMessageId?: string;
  /** The Gmail mailbox it was read from, with `gmailMessageId`. */
  gmailAccount?: string;
};

/** The emails that go even to an address with "Do not email" (PURPOSES, ./purposes.ts). */
const TRANSACTIONAL: ReadonlySet<Purpose> = new Set(purposesWhere("transactional"));

/** Whether the address has "Do not email", in CiviCRM or as an opt-out of ours of all email. */
async function doesNotEmail(address: string): Promise<boolean> {
  const [row] = await query(
    `SELECT 1 FROM contact_permission('newsletter', 'email', $1) d WHERE d.reason = 'do-not-email'`,
    [address],
  );
  return Boolean(row);
}

export async function isBlocked(address: string): Promise<boolean> {
  const [row] = await query("SELECT 1 FROM email_blocks WHERE address = $1", [bareAddress(address)]);
  return !!row;
}

/**
 * An email written only as text, with its words as HTML too
 * (lib/email/plain-email-html.ts), so a mail app shows it in its own font, wrapped
 * to its window, as it shows a letter or a mailing. Its links stay as
 * written, a login link among them: Postmark is told not to send them
 * through its own address, whatever the server is set to. One with HTML of
 * its own, or with no words, as a relay has, is left as it is.
 */
function withHtml(email: Email): Email {
  if (email.HtmlBody || !email.TextBody) return email;
  return { ...email, HtmlBody: plainAsHtml(email.TextBody), TrackLinks: "None" };
}

/**
 * What sendWith() calls on in the modules above this one, which send
 * through it: how to get a connected Gmail account's access token
 * (gmailAccess in gmail-accounts.server.ts), needed only to send by Gmail; and what
 * to do about an address the provider's refusal just blocked (in
 * address-notifications.server.ts, which tells staff if it's a politician's),
 * needed only where it may be one.
 */
export type SendHooks = {
  gmailAccess?: (account: string) => Promise<string>;
  blocked?: (address: string) => Promise<void>;
};

/**
 * Sends an email, unless its address is blocked. The provider refusing an
 * address it suppressed blocks it here too, and `hooks.blocked` is told.
 * Every try is logged in
 * sends, and what only an email has in email_sends; a failure is logged to the console as well. Never throws for
 * the provider, nor once the email has gone, as a failure to log it then is
 * reported and the send still returned: so whatever it throws, nothing went,
 * and a caller can put the email back to try again. Callers decide what to
 * tell people.
 */
export async function sendWith(
  hooks: SendHooks,
  written: Email,
  purpose: Purpose,
  letterId: number | null = null,
  {
    backend = { name: "postmark" },
    sender,
    messageId,
    raw,
    threadId: joins,
    stream,
    copyId,
    transactional = TRANSACTIONAL.has(purpose),
  }: SendOptions = {},
): Promise<SendResult> {
  const email = withHtml(written);
  const address = bareAddress(email.To);
  const from = backend.name === "gmail" ? backend.account : (sender ?? null);
  let rfcId = backend.name === "gmail" ? (messageId ?? newMessageId(await currentOrganisation())) : (messageId ?? null);
  const log = (outcome: SendOutcome, id: string | null = null, threadId: string | null = null) =>
    query(
      `WITH send AS (
         INSERT INTO sends (purpose, letter_id, address, outcome, message_id, provider, went_as, from_address,
           broadcast_message_id)
         VALUES ($1, $2, $3, $4, $5, $6, 'email', $11, $12) RETURNING id, provider)
       INSERT INTO email_sends (send_id, provider, sender, rfc_message_id, gmail_thread_id, subject)
       SELECT id, provider, $7, $8, $9, $10 FROM send`,
      [
        purpose,
        letterId,
        address,
        outcome,
        id,
        backend.name,
        from,
        outcome === "sent" ? rfcId : null,
        threadId,
        email.Subject,
        bareAddress(email.From),
        copyId ?? null,
      ],
    );
  if ((await isBlocked(address)) || (!transactional && (await doesNotEmail(address)))) {
    await log("refused");
    return { sent: false, why: "blocked" };
  }
  let id: string;
  let threadId: string | null = null;
  // Whether the email has been handed to the provider: until then, whatever goes wrong, nothing went.
  let handed = false;
  try {
    if (backend.name === "gmail") {
      if (!hooks.gmailAccess) throw new Error(`No way to reach ${backend.account}'s Gmail`);
      const token = await hooks.gmailAccess(backend.account);
      const message = raw ? raw(rfcId!, now()) : undefined;
      handed = true;
      const sent = message
        ? await sendRawGmail(token, message)
        : await sendGmail(token, { ...email, MessageId: rfcId!, Date: now() }, joins);
      id = sent.id;
      threadId = sent.threadId;
      // The Message-ID it went with, which replies and bounces name, if Gmail gave it one of its own.
      rfcId = (await gmailMessageId(token, sent.id)) ?? rfcId;
    } else {
      // Its Message-ID goes with whatever other headers it has.
      const headers = [...(email.Headers ?? []), ...(rfcId ? [{ Name: "Message-ID", Value: `<${rfcId}>` }] : [])];
      handed = true;
      id = await sendEmail(headers.length ? { ...email, Headers: headers } : email, stream);
    }
  } catch (error) {
    if (error instanceof PostmarkError && error.inactive) {
      // What Postmark said, for the address's page.
      const reason = describeError(error);
      // Postmark names the suppressed addresses, which may be a Cc rather
      // than the To; failing that, it's the To.
      const named = error.inactiveAddresses;
      const inactive = named.length ? named : [address];
      for (const each of inactive) {
        const problem = {
          address: each,
          messageId: null,
          kind: "hard",
          reason,
          canReset: true,
        } as const;
        if ((await recordProblem(problem)) && hooks.blocked) await hooks.blocked(each);
      }
      if (inactive.includes(address)) {
        await log("refused");
        return { sent: false, why: "blocked" };
      }
      await log("failed");
      return { sent: false, why: "refused", detail: reason };
    }
    problem(
      backend.name === "gmail"
        ? emailProblems.sendFailedByGmail({ purpose, account: staffAccount(backend.account) })
        : emailProblems.sendFailed({ purpose }),
      error,
    );
    await log("failed");
    // What the provider said, for whoever looks at the copy that failed.
    const detail = describeError(error);
    // The provider answered, or was never asked for want of a key or a connection: its binding says whose fault that is.
    if (error instanceof GmailError || error instanceof PostmarkError) {
      switch (error.sendFault) {
        case "fix":
          return { sent: false, why: "later", fixNeeded: true, detail };
        case "later":
          return { sent: false, why: "later", fixNeeded: false, detail };
        case "message":
          return { sent: false, why: "refused", detail };
      }
    }
    // No answer at all. Before the email was handed over, as getting a token, nothing went; after, the provider
    // may have taken it before the connection broke.
    return handed ? { sent: false, why: "may-have-gone" } : { sent: false, why: "later", fixNeeded: false, detail };
  }
  // It went: a failure to log it is reported, never thrown, so no caller takes it for one that didn't.
  await log("sent", id, threadId).catch((error: unknown) => problem(emailProblems.sentUnrecorded({ purpose }), error));
  return { sent: true, id, messageId: rfcId, threadId, backend };
}

/**
 * What a complaint means beyond its block, which the features above this one
 * say: called in the transaction that records it, with the problem's ID.
 */
export type Complained = (problem: DeliveryProblem, id: number, db: Queryable) => Promise<void>;

/**
 * Records a bounce or complaint. A hard bounce or complaint blocks the
 * address, or a complaint takes over a bounce's block, as it can't be reset;
 * the audit log says so, as the provider's whose it was (bounceProvider). A complaint is handed to `complained` as well, if
 * given, which opts the address out of every bulk email (optOutOnComplaint
 * in lib/supporters/opt-outs.server.ts). Returns whether it blocked the address.
 */
export async function recordProblem(problem: DeliveryProblem, complained?: Complained): Promise<boolean> {
  const address = bareAddress(problem.address);
  const canReset = problem.kind !== "complaint" && problem.canReset;
  return transaction(async (db) => {
    const [{ id }] = await query<{ id: number }>(
      `INSERT INTO email_problems (address, message_id, kind, reason, can_reset, details, gmail_message_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id::int AS id`,
      [
        address,
        problem.messageId,
        problem.kind,
        problem.reason,
        canReset,
        JSON.stringify(problem.details ?? {}),
        problem.gmailMessageId ?? null,
      ],
      db,
    );
    if (problem.kind === "soft") return false;
    if (problem.kind === "complaint") await complained?.({ ...problem, address }, id, db);
    const blocked = await query(
      `INSERT INTO email_blocks (address, problem_id) VALUES ($1, $2)
       ON CONFLICT (org_id, address) DO UPDATE SET problem_id = EXCLUDED.problem_id
       WHERE $3 AND (SELECT kind FROM email_problems WHERE id = email_blocks.problem_id) <> 'complaint'
       RETURNING address`,
      [address, id, problem.kind === "complaint"],
      db,
    );
    const by = bounceProvider(Boolean(problem.gmailMessageId));
    if (blocked.length) await logChange(by, "block address", { address, kind: problem.kind }, db);
    return blocked.length > 0;
  });
}

/**
 * Asks Postmark to send to an address again, taking it off its suppression
 * list: Postmark's own lift of a block (COPY_PROVIDERS), which only
 * liftBlock calls, as staff unblock the address.
 */
export const unsuppressAtPostmark = (address: string): Promise<void> => unsuppress(address);

/** How a provider lifts its own block on an address, or null where it keeps none (unsuppress, COPY_PROVIDERS). */
export type LiftsOwn = (provider: ProviderOf<"email">) => ((address: string) => Promise<void>) | null;

/**
 * Lifts an address's block: asks the provider whose bounce it was to send
 * to it again, where it keeps a list of its own (`liftsOwn`), but for a
 * hold in CiviCRM, then deletes its block, and logs who did it and why.
 * Refused without a note of why (the audit log refuses one too), and for a
 * complaint, which only the person can undo. Returns whether it was lifted.
 * Staff unblock an address with unblock() (delivery-problems.server.ts), which then
 * sends what waited for it.
 */
export async function liftBlock(address: string, staff: string, note: string, liftsOwn: LiftsOwn): Promise<boolean> {
  if (!note.trim()) return false;
  const [block] = await query<{ canReset: boolean; kind: string; gmailMessageId: string | null }>(
    `SELECT p.can_reset AS "canReset", p.kind, p.gmail_message_id AS "gmailMessageId"
     FROM email_blocks b JOIN email_problems p ON p.id = b.problem_id WHERE b.address = $1`,
    [address],
  );
  if (!block?.canReset) return false;
  // A hold is CiviCRM's, which no provider suppressed.
  const lift = block.kind === "hold" ? null : liftsOwn(bounceProvider(Boolean(block.gmailMessageId)));
  if (lift) await lift(address);
  return transaction(async (db) => {
    const deleted = await query("DELETE FROM email_blocks WHERE address = $1 RETURNING address", [address], db);
    if (deleted.length) await logChange(staff, "unblock address", { address, note }, db);
    return deleted.length > 0;
  });
}

/** A blocked address, for the staff interface. */
export type EmailBlock = {
  address: string;
  kind: "hard" | "complaint" | "hold";
  reason: string;
  /** When the problem that blocked it came. */
  since: Date;
  canReset: boolean;
  /** The bounce was read from a staff member's Gmail, not reported by Postmark. */
  foundInGmail: boolean;
  /** The Gmail mailbox the bounce was read from, with `foundInGmail`. */
  mailbox: string | null;
  /** The politicians with this address. */
  politicians: { id: number; name: string; isTest: boolean }[];
  /** The supporters with this address, by the name the supporters list gives them; none on politicians' lists. */
  supporters: { id: number; name: string | null }[];
  /** The letter whose email found it out, if one did, and the politician it was to. */
  letter: SentLetter | null;
  /** What the email that found it out was, if the site has a record of sending it. */
  purpose: Purpose | null;
  /** The copy of a broadcast whose email found it out, if one did, and the broadcast's title. */
  copy: { id: number; broadcast: number; title: string } | null;
  /** Emails not sent to it since. */
  refused: number;
};

/**
 * The supporters with an address, found by the address their records were
 * linked on, and named as the supporters list names them: the newest name
 * any of their records gives. Not from the identity view, a union of every
 * source, which Postgres prices too high for a lookup per blocked address
 * (docs/database.md). Only on the lists of addresses that aren't
 * politicians', which only staff who may see supporters open.
 */
const BLOCK_SUPPORTERS = `
    (SELECT coalesce(json_agg(json_build_object('id', x.id, 'name', x.name) ORDER BY x.name COLLATE english NULLS LAST, x.id), '[]')
     FROM (SELECT DISTINCT k.supporter_id::int AS id, l.name
           FROM supporter_links k LEFT JOIN supporters_list l ON l.id = k.supporter_id
           WHERE k.matched_by = 'email' AND k.matched_value = b.address) x)`;

/** The blocked addresses' query, with whose they are: politicians' always, supporters' only `withSupporters`. */
const selectBlocks = (withSupporters: boolean) => `
  SELECT b.address, p.kind, p.reason, p.at AS since, p.can_reset AS "canReset",
    ${withSupporters ? BLOCK_SUPPORTERS : "'[]'::json"} AS supporters,
    p.gmail_message_id IS NOT NULL AS "foundInGmail",
    CASE WHEN p.gmail_message_id IS NOT NULL THEN p.details->>'account' END AS mailbox,
    coalesce((SELECT json_agg(json_build_object('id', pol.id, 'name', pol.name, 'isTest', coalesce(seat.is_test, false)) ORDER BY pol.name COLLATE english)
              FROM notable_people pol LEFT JOIN politicians seat ON seat.id = pol.id WHERE pol.email_lower = b.address), '[]') AS politicians,
    (SELECT json_build_object('id', l.id, 'to', pol.name)
     FROM sends s JOIN letters l ON l.id = s.letter_id JOIN notable_people pol ON pol.id = l.notable_person_id
     WHERE s.message_id = p.message_id) AS letter,
    (SELECT s.purpose FROM sends s WHERE s.message_id = p.message_id) AS purpose,
    (SELECT json_build_object('id', c.id, 'broadcast', g.id, 'title', g.title)
     FROM sends s JOIN broadcast_messages c ON c.id = s.broadcast_message_id JOIN mailings g ON g.id = c.mailing_id
     WHERE s.message_id = p.message_id) AS copy,
    (SELECT count(*)::int FROM sends s WHERE s.address = b.address AND s.outcome = 'refused' AND s.at >= p.at) AS refused
  FROM email_blocks b JOIN email_problems p ON p.id = b.problem_id`;

/**
 * Which addresses a list is of: politicians', or every other, staff's and
 * unknown ones included, which may be supporters'. Each has its own page,
 * so an address that's no longer a politician's moves to the other.
 */
export type EmailScope = "politicians" | "others";

/** Whether `column` is a politician's address, or isn't, for `scope`. */
export function inScope(column: string, scope: EmailScope): string {
  return `${scope === "politicians" ? "" : "NOT "}EXISTS (SELECT 1 FROM notable_people pol WHERE pol.email_lower = ${column})`;
}

/** Whether an address is a politician's. */
export async function isPoliticianAddress(address: string): Promise<boolean> {
  const [row] = await query(`SELECT 1 WHERE ${inScope("$1", "politicians")}`, [bareAddress(address)]);
  return !!row;
}

/** The blocks on `addresses`, in no order, with whose they are: supporters' only `withSupporters`. */
export async function emailBlocks(addresses: string[], withSupporters: boolean): Promise<EmailBlock[]> {
  return query<EmailBlock>(`${selectBlocks(withSupporters)} WHERE b.address = ANY($1)`, [addresses]);
}

/** The block on an address, if it has one, such as a politician's, who may have none. */
export async function blockOn(address: string | null): Promise<EmailBlock | undefined> {
  if (!address) return undefined;
  const [block] = await query<EmailBlock>(`${selectBlocks(false)} WHERE b.address = $1`, [bareAddress(address)]);
  return block;
}

/** A letter an email was, for the staff interface: its ID and the name of the politician it was to. */
export type SentLetter = { id: number; to: string };

import "server-only";
import type { MailingRecipientValues } from "./doc";
import { scheduleProblems } from "./schedule";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction } from "@/lib/server/db.server";
import { gmailAccount } from "@/lib/email/gmail-accounts.server";
import { gmailEmail, mailingChannel, postmarkEmail } from "./channels.server";
import type { ChannelResult } from "@/lib/letters/channels.server";
import { politicianAudience, type PoliticianRecipient } from "./recipients.server";
import { politiciansFilterProblems } from "@/lib/politicians/filter-problems.server";
import { mailingsCopy } from "./copy";
import { watch } from "@/lib/email/watchers.server";
import {
  attachmentsOf,
  emailFor,
  getWrittenMailing,
  lockDraft,
  markScheduled,
  type ScheduleResult,
  type WrittenMailing,
} from "./drafts.server";

// What a mailing's draft does that reaches its channels
// (./channels.server.ts): scheduling it, which asks whether the channel
// sends mailings, and sending a test copy. Apart from writing the draft and
// picking who it's for (./drafts.server.ts), so that the politicians list,
// which picks, doesn't reach what sends.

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

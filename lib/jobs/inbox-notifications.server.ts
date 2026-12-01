import "server-only";
import { importPath } from "@/lib/import-runs";
import type { GmailReadResult } from "@/lib/import-run-types";
import { query } from "@/lib/server/db.server";
import { gmailMessageLink } from "@/lib/email/gmail-links";
import { defineKind, notify } from "@/lib/email/notify.server";
import { lettersInbox } from "@/lib/letters/letters-inbox.server";
import { lettersCopy } from "@/lib/letters/copy";

// Mail in the letters inbox a read of Gmail couldn't account for, as news:
// one notification while any is open, about the job that reads Gmail,
// which staff dismiss once they've dealt with the mail by hand.

const JOB = "read-gmail";

const words = lettersCopy.lettersInbox.alert;

/** The newest read's messages it couldn't account for, a line each: who from, its subject, why, and its link. None for none. */
async function lines(): Promise<string[]> {
  const [run] = await query<{ result: GmailReadResult }>(
    `SELECT result FROM import_runs WHERE job = $1 AND status <> 'failed'
       AND EXISTS (SELECT 1 FROM jsonb_array_elements(result->'accounts') a WHERE jsonb_array_length(a->'notUnderstood') > 0)
     ORDER BY at DESC, id DESC LIMIT 1`,
    [JOB],
  );
  return (run?.result.accounts ?? []).flatMap((account) =>
    (account.notUnderstood ?? []).map((m) =>
      words.line({
        from: m.from,
        subject: m.subject,
        why: lettersCopy.lettersInbox.reasons[m.reason],
        link: gmailMessageLink(account.account, m.gmailMessageId),
      }),
    ),
  );
}

/** Mail in the letters inbox not understood: each message, with a link to it in Gmail, and a link to the run. */
export const lettersNotUnderstood = defineKind({
  kind: "letters-not-understood",
  look: async () => {
    const found = await lines();
    return found.length > 0 ? found : null;
  },
  words: (found) => ({
    title: words.title(found.length, lettersInbox()!),
    detail: words.detail,
    action: words.action,
    href: importPath(JOB),
    extra: found,
  }),
  // News, which only Dismiss ends.
  sweep: async () => undefined,
});

/**
 * Opens the notification of mail not understood, after a read that found
 * some, counting the messages the newest read found, or, while it's open,
 * updates how many; linking to the site `request` came to.
 */
export async function notifyNotUnderstood(request: Request | undefined): Promise<void> {
  await notify(lettersNotUnderstood, { job: JOB }, { messages: (await lines()).length }, request);
}

// Staff Gmail accounts connected in a flow's database, as staff connect
// them on /staff/me, so the site can send from them and read them; and
// replies arriving in them, for the hourly read to find.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { connectLettersInbox, databaseUrl } from "@/scripts/fresh-database.mjs";
import { FIXTURE_NOW, fixtureEnv } from "@/lib/server/fixtures/fixture-env.mjs";
import { deliverToGmail } from "@/lib/server/fixtures/letters-inbox";
import { LETTERS_INBOX_DIR, OUTBOX_DIR } from "../checkout.mjs";

/** Connects `email`'s Gmail, as someone logged in as it would on /staff/me, so the site can send from it. */
export function connectGmail(database: string, email: string) {
  connectLettersInbox(databaseUrl(database), email, fixtureEnv({ outboxDir: OUTBOX_DIR }).GMAIL_TOKEN_KEY);
}

/** Connects Joseph's and policy@'s Gmail, the fake mailboxes of lib/server/fixtures/policy-mailbox.ts. */
export function connectPolicyMailboxes(database: string) {
  for (const email of ["joseph@pauseai.uk", "policy@pauseai.uk"]) connectGmail(database, email);
}

/** The replies the fixtures keep, whole, in lib/server/fixtures/letter-replies/. */
const REPLIES = join(process.cwd(), "lib", "server", "fixtures", "letter-replies");

/**
 * The reply `file` of lib/server/fixtures/letter-replies/, sent now to
 * `to`, and, given `answers`, in reply to the email with that Message-ID,
 * whatever the file says.
 */
export function fixtureReply(file: string, to: string, answers?: string): string {
  const message = readFileSync(join(REPLIES, file), "latin1");
  // As Gmail takes it in, with Google's Authentication-Results passing for the sender's domain (tests/fixtures/test-mail.ts).
  const domain = /^From: .*@([^>\s]+)/m.exec(message)![1];
  const auth = `Authentication-Results: mx.google.com; dkim=pass header.i=@${domain}; spf=pass smtp.mailfrom=${domain}; dmarc=pass (p=REJECT) header.from=${domain}`;
  const raw = `${auth}\n${message}`
    .replace(/^To: .*$/m, `To: ${to}`)
    .replace(/^Date: .*$/m, `Date: ${new Date(FIXTURE_NOW).toUTCString()}`);
  if (!answers) return raw;
  const id = answers.replace(/^<|>$/g, "");
  return raw
    .replace(/^(?:In-Reply-To|References): .*\r?\n/gm, "")
    .replace(/^(Message-ID: .*)$/m, `$1\nIn-Reply-To: <${id}>\nReferences: <${id}>`);
}

/**
 * The reply `file` (fixtureReply) arrives in `account`'s Gmail in the flow
 * on `database`, as an answer to the email whose Message-ID is `answers`.
 * The hourly read (readInbox) then finds it.
 */
export function deliverReply(database: string, account: string, file: string, answers: string) {
  deliverToGmail(account, fixtureReply(file, account, answers), { scope: database, dir: LETTERS_INBOX_DIR });
}

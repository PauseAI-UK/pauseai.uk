// A broadcast email sent by the sending job, as a flow needs one to follow
// a link in it: the copy's link token, which its unsubscribe link and its
// links to write to an MP carry, read from the email as it went.
import { expect, type APIRequestContext } from "@playwright/test";
import { BASE } from "./fixtures";
import { connectGmail } from "./gmail-steps";
import { newestEmailTo } from "./outbox-steps";
import { addRowTo } from "./rows";

/** The mailbox broadcast emails go from. */
const HELLO = "hello@pauseai.uk";

/**
 * Sends `title`, a broadcast email under `topic` to everyone on its list by
 * email, from hello@'s Gmail, by the sending job, as Jo scheduled it an hour
 * ago; gives the link token of the copy that went to `address`. The flow has
 * imported who's on the list, and CiviCRM's records in the last day, which
 * sending checks first.
 */
export async function sentCopyToken(
  request: APIRequestContext,
  database: string,
  title: string,
  topic: "newsletter" | "events",
  address: string,
): Promise<string> {
  connectGmail(database, HELLO);
  addRowTo(database, "mailings", {
    title,
    subject: title,
    topic,
    filter: { list: "supporters", params: { contact: `email:${topic}:yes` } },
    body: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Here's what's on this month." }] }],
    },
    created_by: "jo@pauseai.uk",
    sent_from: HELLO,
    from_name: "PauseAI UK",
    due_at: "2026-10-16T11:00:00Z",
    state: "scheduled",
  });
  const res = await request.post(`${BASE}/api/cron/send-mailings`, {
    headers: { Authorization: "Bearer fixture-cron-secret" },
  });
  expect(res.ok()).toBe(true);
  const email = newestEmailTo(address);
  const token = /\/contact-preferences\/m\/([\w-]+)/.exec(email?.TextBody ?? "")?.[1];
  expect(token, `the unsubscribe link in ${title} to ${address}`).toBeTruthy();
  return token!;
}

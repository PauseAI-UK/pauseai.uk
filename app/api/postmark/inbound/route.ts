import { isPostmark } from "@/lib/email/postmark-webhooks.server";
import { forwardReply, INBOUND_EMAIL } from "@/lib/letters/inbound.server";
import { serverProblems } from "@/lib/server/copy";
import { webhookRoute, WHOSE_ADDRESS } from "@/lib/server/webhook-route.server";

/**
 * Postmark's inbound webhook: mail to a letter's own address, such as jane.smith.482913@letters.pauseai.uk. Says
 * how many it forwarded the email to.
 */
export const POST = webhookRoute({
  from: "Postmark inbound",
  service: "postmark",
  // Only the address that serves the API takes replies to letters, which are its organisation's alone, with its
  // webhook's user and password.
  verify: async (request: Request) => ((await isPostmark(request)) ? { organisation: WHOSE_ADDRESS } : undefined),
  // Postmark gives this webhook's calls no ID. A reply is kept on its letter once, by the email's own ID, but one
  // sent again is forwarded again.
  id: null,
  body: "json",
  // It makes one type of call, an email that arrived, which nothing in its body names.
  events: (body) => [{ type: "Inbound", event: body }],
  shapes: { Inbound: INBOUND_EMAIL },
  handlers: { Inbound: async (email) => (await forwardReply(email)).length },
  problems: { unreadable: serverProblems.badBody({ from: "Postmark" }) },
  answer: ([forwarded = 0]: number[]) => ({ forwarded }),
});

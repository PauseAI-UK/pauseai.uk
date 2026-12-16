import { isPostmark } from "@/lib/email/postmark-webhooks.server";
import { forwardReply, type InboundEmail } from "@/lib/letters/inbound.server";
import { serverProblems } from "@/lib/server/copy";
import { oneEvent, webhookRoute, WHOSE_ADDRESS } from "@/lib/server/webhook-route.server";

/** The one type of call the inbound webhook makes, an email that arrived, which nothing in its body names. */
const INBOUND_TYPES = ["Inbound"] as const;

/**
 * Postmark's inbound webhook: mail to a letter's own address, such as jane.smith.482913@letters.pauseai.uk. Says
 * how many it forwarded the email to.
 */
export const POST = webhookRoute({
  from: "Postmark inbound",
  // Only the address that serves the API takes replies to letters, which are its organisation's alone, with its
  // webhook's user and password.
  verify: async (request: Request) => ((await isPostmark(request)) ? { organisation: WHOSE_ADDRESS } : undefined),
  // Postmark gives this webhook's calls no ID. A reply is kept on its letter once, by the email's own ID, but one
  // sent again is forwarded again.
  id: null,
  body: "json",
  events: oneEvent<InboundEmail>(() => INBOUND_TYPES[0]),
  types: INBOUND_TYPES,
  handlers: { Inbound: async (email) => (await forwardReply(email)).length },
  problems: { unreadable: serverProblems.badBody({ from: "Postmark" }) },
  answer: ([forwarded = 0]: number[]) => ({ forwarded }),
});

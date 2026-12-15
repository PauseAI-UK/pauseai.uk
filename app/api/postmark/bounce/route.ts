import {
  bounceProblem,
  complaintProblem,
  isPostmark,
  POSTMARK_RECORD_TYPES,
  type PostmarkRecord,
  recordDelivery,
} from "@/lib/email/postmark-webhooks.server";
import { recordAutoResponder } from "@/lib/letters/inbound.server";
import { handleIfDeliveryProblem } from "@/lib/oversight/delivery-problems.server";
import { serverProblems } from "@/lib/server/copy";
import { oneEvent, webhookRoute, WHOSE_ADDRESS } from "@/lib/server/webhook-route.server";

/**
 * Postmark's bounce, spam complaint and delivery webhooks, the bounce one
 * bringing the automatic replies sent to our bounce address too. Says
 * whether it was one it could record.
 */
export const POST = webhookRoute({
  from: "Postmark",
  // The webhook's password is the environment's, one for every call, so nothing in a call says whose it is.
  verify: (request: Request) => (isPostmark(request) ? { organisation: WHOSE_ADDRESS } : undefined),
  // Postmark's ID for a call (X-PM-Webhook-Trace-Id) isn't on every one, and nothing is kept by it. A delivery
  // marks its copy once, and an automatic reply is kept once, by the bounce's own ID. A bounce or complaint sent
  // again is recorded again.
  id: null,
  body: "json",
  events: oneEvent<PostmarkRecord>((record) => record.RecordType),
  types: POSTMARK_RECORD_TYPES,
  handlers: {
    Delivery: async (record) => {
      await recordDelivery(record);
      return true;
    },
    Bounce: async (record, { request }) =>
      (await recordAutoResponder(record)) || handleIfDeliveryProblem(bounceProblem(record), request),
    SpamComplaint: (record, { request }) => handleIfDeliveryProblem(complaintProblem(record), request),
  },
  problems: { unreadable: serverProblems.badBody({ from: "Postmark" }) },
  answer: (recorded: boolean[]) => ({ recorded: recorded.some(Boolean) }),
});

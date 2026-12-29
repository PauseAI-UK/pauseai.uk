import {
  bounceProblem,
  complaintProblem,
  isAutoResponder,
  POSTMARK_SHAPES,
  recordDelivery,
  signedByPostmark,
} from "@/lib/email/postmark-webhooks.server";
import { recordAutoResponder } from "@/lib/letters/inbound.server";
import { handleDeliveryProblem } from "@/lib/oversight/delivery-problems.server";
import { serverProblems } from "@/lib/server/copy";
import { oneEvent, webhookRoute } from "@/lib/server/webhook-route.server";

/**
 * Postmark's bounce, spam complaint and delivery webhooks, the bounce one
 * bringing the automatic replies sent to our bounce address too. Says
 * whether it was one it could record.
 */
export const POST = webhookRoute({
  from: "Postmark",
  service: "postmark",
  // The webhook's user and password say which organisation's Postmark server sent it, whichever address it came to.
  verify: signedByPostmark,
  // Postmark's ID for a call (X-PM-Webhook-Trace-Id) isn't on every one, and nothing is kept by it. A delivery
  // marks its copy once, and an automatic reply is kept once, by the bounce's own ID. A bounce or complaint sent
  // again is recorded again.
  id: null,
  body: "json",
  events: oneEvent("RecordType"),
  shapes: POSTMARK_SHAPES,
  handlers: {
    Delivery: async (record) => {
      await recordDelivery(record);
      return true;
    },
    Bounce: async (record) => {
      if (isAutoResponder(record)) await recordAutoResponder(record);
      else await handleDeliveryProblem(bounceProblem(record));
      return true;
    },
    SpamComplaint: async (record) => {
      await handleDeliveryProblem(complaintProblem(record));
      return true;
    },
  },
  problems: { unreadable: serverProblems.badBody({ from: "Postmark" }) },
  answer: (recorded: boolean[]) => ({ recorded: recorded.some(Boolean) }),
});

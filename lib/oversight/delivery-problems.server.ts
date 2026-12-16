import "server-only";
import { COPY_PROVIDERS } from "@/lib/broadcasts/providers.server";
import type { DeliveryProblem } from "@/lib/email/email.server";
import { liftBlock } from "@/lib/email/email.server";
import { handleDeliveryProblemWith, type DeliveryHooks } from "@/lib/email/delivery-problems.server";
import { broadcastBounces } from "@/lib/broadcasts/bounces.server";
import { forgetUnreachable } from "@/lib/broadcasts/unreachable.server";
import { isInternational } from "@/lib/phone";
import { letterBounces } from "@/lib/letters/bounces.server";
import { resendAfterFix } from "@/lib/letters/relays.server";
import { optOutOnComplaint } from "@/lib/supporters/opt-outs.server";
import { offCalendarAfter } from "@/lib/supporters/email-settings.server";
import { bareAddress } from "@/lib/email-parsing/addresses";

// The sending layer's bounces and complaints (lib/email/delivery-problems.server.ts),
// with what each feature that sends does about its own emails', and the
// unblocking of an address that the pages of blocked addresses do.

/**
 * What letters', broadcasts' and supporters' code does about a bounce or
 * complaint: each purpose's hook, or null for one whose email's problem
 * needs nothing more than its address recorded, and blocked if it's hard.
 */
const HOOKS: DeliveryHooks = {
  purposes: {
    ...letterBounces,
    ...broadcastBounces,
    "supporter-notice": null,
    "office-notice": null,
    "forwarded-reply": null,
    "staff-login": null,
    "staff-alert": null,
    "staff-report": null,
    "mailing-test": null,
    "preferences-link": null,
    "bulk-notice": null,
    "conference-notice": null,
    "broadcast-answer": null,
    "mailing-answer": null,
  },
  complained: optOutOnComplaint,
};

/**
 * Records a bounce or complaint and hands it to its email's purpose
 * (handleDeliveryProblemWith). A complaint's address, opted out of every
 * bulk email by it (optOutOnComplaint), then comes off our Luma calendar
 * too. `request` is the call that brought it, for links in alerts.
 */
export async function handleDeliveryProblem(problem: DeliveryProblem, request?: Request): Promise<void> {
  await handleDeliveryProblemWith(HOOKS, problem, request);
  if (problem.kind === "complaint") {
    await offCalendarAfter([{ address: bareAddress(problem.address), list: "bulk", source: "postmark-complaint" }]);
  }
}

/**
 * Handles what a webhook's record was found to be, if a bounce or complaint
 * (handleDeliveryProblem); says whether it was one.
 */
export async function handleIfDeliveryProblem(found: DeliveryProblem | undefined, request: Request): Promise<boolean> {
  if (found) await handleDeliveryProblem(found, request);
  return found !== undefined;
}

/**
 * Unblocks an address for staff (liftBlock, which says when it's refused),
 * then sends what the letters inbox held for it (resendAfterFix); or a
 * number WhatsApp couldn't reach, so the next text tries it
 * (forgetUnreachable). Returns whether it was unblocked.
 */
export async function unblock(address: string, staff: string, note: string): Promise<boolean> {
  if (isInternational(address)) return forgetUnreachable(address, staff, note);
  const unblocked = await liftBlock(address, staff, note, (provider) => COPY_PROVIDERS[provider].unsuppress);
  if (unblocked) await resendAfterFix({ address });
  return unblocked;
}

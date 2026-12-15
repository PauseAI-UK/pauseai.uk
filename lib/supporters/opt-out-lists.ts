import type { SubscriptionEvent } from "@/lib/server/outside-services/civicrm.server";
import type { Topic } from "./contact-permissions";

// What an opt-out can stop, and what each is to the rest of the site. Their
// words are supportersCopy.optOutLists
// (app/(staff)/staff/_components/supporters/copy.ts), keyed the same way.

/**
 * What an opt-out stops: a topic by its way; every bulk email (`bulk`, by
 * email alone); or everything by its way (`all`), which by email is "Do not
 * email" and by a number is every text or every call, whatever topics there
 * are.
 */
export type OptOutList = Topic | "bulk" | "all";

type OptOutListEntry = {
  /**
   * What an opt-out of ours from it by email is to CiviCRM; null for one it
   * has no list or flag for. An opt-out by text or call is never sent.
   */
  civicrm: Pick<SubscriptionEvent, "change" | "list"> | null;
  /** Whether an opt-out from it by email takes the address off our Luma calendar. */
  offCalendar: boolean;
};

export const OPT_OUT_LISTS = {
  newsletter: { civicrm: { change: "unsubscribe", list: "newsletter" }, offCalendar: false },
  events: { civicrm: null, offCalendar: true },
  volunteering: { civicrm: { change: "unsubscribe", list: "volunteer_updates" }, offCalendar: false },
  bulk: { civicrm: { change: "no_bulk_email" }, offCalendar: true },
  // By email, only CiviCRM's own check before a broadcast makes one, which it needn't be told of.
  all: { civicrm: null, offCalendar: true },
} as const satisfies Record<OptOutList, OptOutListEntry>;

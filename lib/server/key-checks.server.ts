import "server-only";
import type { KeyService } from "@/lib/organisation-keys";
import { lumaCalendarName } from "./outside-services/luma-calendar.server";
import { OutsideFailure, type FailureKind } from "./outside-services/outside-failure.server";

// Whether an organisation's key to a service works, for its Keys page: the
// site asks the service something harmless with it, as Luma for the name of
// the key's calendar. A key the service refuses is an answer to show, not a
// failure to report.

/** What asking with a key came to: what the service said, or how it failed. */
export type KeyCheck = { works: true; said: string } | { works: false; kind: FailureKind };

/**
 * Asks `service` something harmless with the organisation in hand's key:
 * undefined for a service there's nothing to ask, as a webhook's secret,
 * which only signs what the service sends.
 */
export async function checkKey(service: KeyService): Promise<KeyCheck | undefined> {
  if (service !== "luma") return undefined;
  try {
    return { works: true, said: await lumaCalendarName() };
  } catch (error) {
    if (!(error instanceof OutsideFailure)) throw error;
    return { works: false, kind: error.kind };
  }
}

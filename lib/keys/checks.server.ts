import "server-only";
import { servicesByOutside, type KeyService, type OutsideService } from "@/lib/keys/keys";
import type { Organisation } from "@/lib/organisations";
import { keySource, type KeySource } from "@/lib/server/organisation-keys.server";
import { lumaCalendar } from "@/lib/server/outside-services/luma-calendar.server";
import { OutsideFailure, type FailureKind } from "@/lib/server/outside-services/outside-failure.server";

// Whether an organisation's key to a service works, for its Keys page: the
// site asks the service something harmless with it, as Luma for the name of
// the key's calendar. A key the service refuses is an answer to show, not a
// failure to report.

/** What asking with a key came to: what the service named, its page there and its page to manage it, or how it failed. */
export type KeyCheck =
  { works: true; said: string; link: string; manage: string } | { works: false; kind: FailureKind };

/**
 * Asks `service` something harmless with the organisation in hand's key:
 * undefined for a service there's nothing to ask, as a webhook's secret,
 * which only signs what the service sends.
 */
export async function checkKey(service: KeyService): Promise<KeyCheck | undefined> {
  if (service !== "luma") return undefined;
  try {
    const { name, url, manage } = await lumaCalendar();
    return { works: true, said: name, link: url, manage };
  } catch (error) {
    if (!(error instanceof OutsideFailure)) throw error;
    return { works: false, kind: error.kind };
  }
}

/** What the Keys page shows of one key: where it comes from, and what asking the service with it came to. */
export type KeyView = { service: KeyService; source: KeySource; check?: KeyCheck };

/**
 * The organisation in hand's Keys page: a card for each outside service its
 * jobs need, with each of its keys, where it comes from, and, for one there
 * is, what asking the service with it came to.
 */
export async function keyCards(organisation: Organisation): Promise<{ outside: OutsideService; views: KeyView[] }[]> {
  return Promise.all(
    servicesByOutside(organisation).map(async ([outside, services]) => ({
      outside,
      views: await Promise.all(
        services.map(async (service): Promise<KeyView> => {
          const source = await keySource(service);
          return { service, source, ...(source.from !== "none" && { check: await checkKey(service) }) };
        }),
      ),
    })),
  );
}

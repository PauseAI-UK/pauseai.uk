import "server-only";
import { servicesByOutside, type KeyService, type OutsideWithKeys } from "@/lib/keys/keys";
import type { Organisation } from "@/lib/organisations";
import { keySource, type KeySource } from "@/lib/server/organisation-keys.server";
import { lumaCalendar } from "@/lib/server/outside-services/luma-calendar.server";
import { OutsideFailure, type FailureKind } from "@/lib/server/outside-services/outside-failure.server";

// Whether an organisation's key to a service works, for its Keys page: the
// site asks the service something harmless with it, as Luma for the name of
// the key's calendar. A key the service refuses is an answer to show, not a
// failure to report.

/** What asking with a key came to: what the service named, and its page there, or how it failed. */
export type KeyCheck = { works: true; said: string; link: string } | { works: false; kind: FailureKind };

/**
 * What the site asks each service with its key, and what the service named
 * and its page there: null for a key there's nothing to ask with, as a
 * webhook's secret, which only signs what the service sends.
 */
const ASKS: { [Service in KeyService]: (() => Promise<{ said: string; link: string }>) | null } = {
  luma: async () => {
    const { name, url } = await lumaCalendar();
    return { said: name, link: url };
  },
  "luma-webhook": null,
};

/**
 * Asks `service` something harmless with the organisation in hand's key
 * (ASKS): undefined for a key there's nothing to ask with.
 */
export async function checkKey(service: KeyService): Promise<KeyCheck | undefined> {
  const ask = ASKS[service];
  if (!ask) return undefined;
  try {
    return { works: true, ...(await ask()) };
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
export async function keyCards(organisation: Organisation): Promise<{ outside: OutsideWithKeys; views: KeyView[] }[]> {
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

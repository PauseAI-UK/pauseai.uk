import "server-only";
import {
  comesOf,
  postmarkWebhookAddress,
  servicesByOutside,
  type KeyService,
  type OutsideWithKeys,
} from "@/lib/keys/keys";
import type { Organisation } from "@/lib/organisations";
import { keySource, madeKey, type KeySource } from "@/lib/server/organisation-keys.server";
import { lumaCalendar } from "@/lib/server/outside-services/luma-calendar.server";
import { OutsideFailure, type FailureKind } from "@/lib/server/outside-services/outside-failure.server";
import {
  postmarkServer,
  postmarkStreams,
  postmarkWebhooks,
  streamId,
  type PostmarkStream,
} from "@/lib/server/outside-services/postmark.server";

// Whether an organisation's key to a service works, for its Keys page: the
// site asks the service something harmless with it, as Luma for the name of
// the key's calendar. A key the service refuses is an answer to show, not a
// failure to report. Where the service is set up on its side too, as
// Postmark's server is with its streams and webhooks, the page says
// whether each part of that is as the site needs it.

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
  postmark: async () => {
    const { name, link } = await postmarkServer();
    return { said: name, link };
  },
  "postmark-webhook": null,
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

/**
 * Each part of a service's setup on its side, as the Keys page checks it,
 * with what can be wrong with it: for Postmark, its two streams, which
 * may not be there (`none`); that we handle the broadcast stream's
 * unsubscribes, where it may handle them itself (`not-custom`); and each
 * stream's webhook to the organisation's address, which may send another
 * user or password (`password`), or not send some of the records the site
 * needs (`records`).
 */
type Setups = {
  outbound: "none";
  broadcast: "none";
  unsubscribes: "none" | "not-custom";
  "outbound-webhook": "none" | "password" | "records";
  "broadcast-webhook": "none" | "password" | "records";
};

export type SetupCheck = keyof Setups;

/** What can be wrong with a part of the setup. */
export type SetupProblem<Check extends SetupCheck> = Setups[Check];

/**
 * How a part of the setup stands: as the site needs it (`problem` null), or
 * what's wrong, with the records a webhook doesn't send, where that's it.
 */
export type SetupLine = {
  [Check in SetupCheck]: { check: Check; problem: Setups[Check] | null; records: string[] };
}[SetupCheck];

/** The records each stream's webhook has to send: bounces and complaints, and on the broadcast stream, deliveries of its copies. */
const WEBHOOK_RECORDS: Record<PostmarkStream, string[]> = {
  transactional: ["Bounce", "SpamComplaint"],
  broadcast: ["Bounce", "SpamComplaint", "Delivery"],
};

/** An address without its user and password, or a slash at its end, to compare with another. */
function bare(address: string): string {
  const url = new URL(address);
  url.username = "";
  url.password = "";
  return url.href.replace(/\/$/, "");
}

/** How the webhook of `stream` at `address`, sending `credentials`, stands: the best of those at the address. */
async function webhookLine(
  check: "outbound-webhook" | "broadcast-webhook",
  stream: PostmarkStream,
  address: string,
  credentials: string,
): Promise<SetupLine> {
  const there = (await postmarkWebhooks(stream)).filter((webhook) => bare(webhook.url) === bare(address));
  const right = there.filter((webhook) => webhook.credentials === credentials);
  if (there.length === 0) return { check, problem: "none", records: [] };
  if (right.length === 0) return { check, problem: "password", records: [] };
  const missing = WEBHOOK_RECORDS[stream].filter(
    (record) => !right.some((webhook) => webhook.records.includes(record)),
  );
  return { check, problem: missing.length > 0 ? "records" : null, records: missing };
}

/** Postmark's setup, as the site needs it for the organisation, whose webhook sends `credentials`. */
async function postmarkSetup(organisation: Organisation, credentials: string): Promise<SetupLine[]> {
  const streams = await postmarkStreams();
  const stream = (ours: PostmarkStream, type: string) =>
    streams.find((each) => each.ID === streamId(ours) && each.MessageStreamType === type);
  const broadcast = stream("broadcast", "Broadcasts");
  const address = postmarkWebhookAddress(organisation, credentials);
  const found = (check: "outbound" | "broadcast", there: unknown): SetupLine => ({
    check,
    problem: there ? null : "none",
    records: [],
  });
  return [
    found("outbound", stream("transactional", "Transactional")),
    found("broadcast", broadcast),
    {
      check: "unsubscribes",
      problem: !broadcast ? "none" : broadcast.unsubscribes === "Custom" ? null : "not-custom",
      records: [],
    },
    await webhookLine("outbound-webhook", "transactional", address, credentials),
    await webhookLine("broadcast-webhook", "broadcast", address, credentials),
  ];
}

/**
 * How each outside service is set up on its side, for its card, once its
 * main key works: Luma has nothing to check; Postmark has its streams and
 * webhooks, which send the webhook's user and password the site made.
 */
const SETUPS: {
  [Outside in OutsideWithKeys]: (organisation: Organisation, made: MadeKey[]) => Promise<SetupLine[]>;
} = {
  luma: async () => [],
  postmark: (organisation, made) =>
    postmarkSetup(organisation, made.find((each) => each.service === "postmark-webhook")!.key),
};

/** A key the site made for an organisation, as its card shows it. */
type MadeKey = { service: KeyService; key: string };

/** What the Keys page shows of one key: where it comes from, and what asking the service with it came to. */
export type KeyView = { service: KeyService; source: KeySource; check?: KeyCheck };

/**
 * An outside service's card on the Keys page: its keys, how its setup on
 * its side stands, where its main key works (else none), and the keys the
 * site made for it, by service, which the card shows to give the service.
 */
export type KeyCardData = {
  outside: OutsideWithKeys;
  views: KeyView[];
  setup: SetupLine[];
  made: MadeKey[];
};

/**
 * The organisation in hand's Keys page: a card for each outside service it
 * needs, with each of its keys, where it comes from, and, for one there
 * is, what asking the service with it came to. A key the site makes is made
 * now if it hasn't one, as `by`, the admin looking.
 */
export async function keyCards(organisation: Organisation, by: string): Promise<KeyCardData[]> {
  return Promise.all(
    servicesByOutside(organisation).map(async ([outside, services]) => {
      const made = await Promise.all(
        services
          .filter((service) => comesOf(service) === "made")
          .map(async (service) => ({ service, key: await madeKey(service, by) })),
      );
      const views = await Promise.all(
        services.map(async (service): Promise<KeyView> => {
          const source = await keySource(service);
          return { service, source, ...(source.from !== "none" && { check: await checkKey(service) }) };
        }),
      );
      const works = views[0].check?.works === true;
      return { outside, views, setup: works ? await SETUPS[outside](organisation, made) : [], made };
    }),
  );
}

import "server-only";
import {
  LUMA_WEBHOOK_TYPES,
  lumaWebhookAddress,
  postmarkWebhookAddress,
  servicesByOutside,
  thatCome,
  type KeyService,
  type OutsideWithKeys,
} from "@/lib/keys/keys";
import type { Organisation } from "@/lib/organisations";
import { keepKey, keySource, madeKey, organisationKey, type KeySource } from "@/lib/server/organisation-keys.server";
import { lumaCalendar } from "@/lib/server/outside-services/luma-calendar.server";
import {
  lumaWebhooks,
  makeLumaWebhook,
  type LumaWebhookSetup,
} from "@/lib/server/outside-services/luma-webhook-setup.server";
import { OutsideFailure, type FailureKind } from "@/lib/server/outside-services/outside-failure.server";
import { businessNumber, managerLink, WhatsAppRequestError } from "@/lib/server/outside-services/whatsapp.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { phoneWords } from "@/lib/phone";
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
// Luma's calendar is with its webhook, and Postmark's server with its
// streams and webhooks, the page says whether each part of that is as the
// site needs it. A webhook whose secret the service makes, as Luma's is,
// the site sets up itself, at an admin's press, and keeps the secret.

/** What asking with a key came to: what the service named, and its page there, or how it failed. */
export type KeyCheck = { works: true; said: string; link: string } | { works: false; kind: FailureKind };

/**
 * Our WhatsApp number, as Meta says it with the token and the account ID
 * kept beside it, written the organisation's country's way, and the
 * account in WhatsApp Manager. Without an account ID, the token can't be
 * asked with, as it may reach several accounts: as a key refused, though
 * the card says the ID is missing before asking.
 */
async function whatsAppNumber(token: string): Promise<{ said: string; link: string }> {
  const accountId = await organisationKey("whatsapp-account");
  if (!accountId) throw new WhatsAppRequestError("No WhatsApp account ID beside the token", null, null, 401);
  const { number } = await businessNumber({ token, accountId });
  return { said: phoneWords(number, (await currentOrganisation()).country), link: managerLink(accountId) };
}

/**
 * What the site asks each service with its key, and what the service named
 * and its page there: null for a key there's nothing to ask with, as a
 * webhook's secret, which only signs what the service sends, or WhatsApp's
 * account ID, which is asked with beside its token.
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
  whatsapp: async () => whatsAppNumber((await organisationKey("whatsapp"))!),
  "whatsapp-account": null,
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
 * with what can be wrong with it. For Luma, the calendar's webhook to the
 * organisation's address, among those made through Luma's API, which are
 * all it lists: it may not be there (`none`), sign with another secret
 * than the one the site keeps (`secret`), be paused (`paused`), or not
 * send some of the types the site handles (`records`).
 * For Postmark, its two streams, which may not be there (`none`); that we
 * handle the broadcast stream's unsubscribes, where it may handle them
 * itself (`not-custom`); and each stream's webhook to the organisation's
 * address, which may send another user or password (`password`), or not
 * send some of the records the site needs (`records`).
 */
type Setups = {
  "luma-webhook": "none" | "secret" | "paused" | "records";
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
 * what's wrong, with the records a webhook doesn't send, where that's it;
 * and the key whose setting up by the site puts it right (`setUp`,
 * setUpKey()), or null where there's nothing wrong, or an admin puts it
 * right on the service's side.
 */
export type SetupLine = {
  [Check in SetupCheck]: {
    check: Check;
    problem: Setups[Check] | null;
    records: string[];
    setUp: KeyService | null;
  };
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
  if (there.length === 0) return { check, problem: "none", records: [], setUp: null };
  if (right.length === 0) return { check, problem: "password", records: [], setUp: null };
  const missing = WEBHOOK_RECORDS[stream].filter(
    (record) => !right.some((webhook) => webhook.records.includes(record)),
  );
  return { check, problem: missing.length > 0 ? "records" : null, records: missing, setUp: null };
}

/** Postmark's setup, as the site needs it for the organisation, whose webhook sends `credentials`. */
async function postmarkSetup(organisation: Organisation, credentials: string): Promise<SetupLine[]> {
  const streams = await postmarkStreams();
  const stream = (ours: PostmarkStream, type: string) =>
    streams.find((each) => each.ID === streamId(ours) && each.MessageStreamType === type);
  const broadcast = stream("broadcast", "Broadcasts");
  const address = postmarkWebhookAddress(organisation);
  const found = (check: "outbound" | "broadcast", there: unknown): SetupLine => ({
    check,
    problem: there ? null : "none",
    records: [],
    setUp: null,
  });
  return [
    found("outbound", stream("transactional", "Transactional")),
    found("broadcast", broadcast),
    {
      check: "unsubscribes",
      problem: !broadcast ? "none" : broadcast.unsubscribes === "Custom" ? null : "not-custom",
      records: [],
      setUp: null,
    },
    await webhookLine("outbound-webhook", "transactional", address, credentials),
    await webhookLine("broadcast-webhook", "broadcast", address, credentials),
  ];
}

/** The calendar's webhooks to the organisation's address, of those Luma's API lists: those sending first. */
async function lumaWebhooksTo(organisation: Organisation): Promise<LumaWebhookSetup[]> {
  const address = bare(lumaWebhookAddress(organisation));
  const there = (await lumaWebhooks()).filter((webhook) => bare(webhook.url) === address);
  return [...there.filter((webhook) => webhook.active), ...there.filter((webhook) => !webhook.active)];
}

/**
 * How the calendar's webhook to the organisation's address stands: the best
 * of those there, which signs with the secret the site keeps, sends, and
 * sends every type the site handles ("*" is every type). Setting the key
 * up puts right a webhook that isn't there, or one whose secret the site
 * doesn't keep; an admin turns a paused one back on, or ticks its types, on
 * Luma.
 */
async function lumaSetup(organisation: Organisation): Promise<SetupLine[]> {
  const check = "luma-webhook";
  const secret = await organisationKey("luma-webhook");
  const there = await lumaWebhooksTo(organisation);
  const right = there.filter((webhook) => webhook.secret === secret);
  const active = right.filter((webhook) => webhook.active);
  if (there.length === 0) return [{ check, problem: "none", records: [], setUp: "luma-webhook" }];
  if (right.length === 0) return [{ check, problem: "secret", records: [], setUp: "luma-webhook" }];
  if (active.length === 0) return [{ check, problem: "paused", records: [], setUp: null }];
  const missing = LUMA_WEBHOOK_TYPES.filter(
    (type) => !active.some((webhook) => webhook.types.includes(type) || webhook.types.includes("*")),
  );
  return [{ check, problem: missing.length > 0 ? "records" : null, records: missing, setUp: null }];
}

/**
 * The secret the calendar's webhook to the organisation's address signs
 * with: that of the one there, a sending one before a paused one, else of
 * one made now, which sends the types the site handles.
 */
async function lumaWebhookSecret(organisation: Organisation): Promise<string> {
  const [there] = await lumaWebhooksTo(organisation);
  return (there ?? (await makeLumaWebhook(lumaWebhookAddress(organisation), LUMA_WEBHOOK_TYPES))).secret;
}

/**
 * How the site sets up each key its service gives (`given`, lib/keys/keys.ts):
 * it sees the service has the webhook the key is for, and answers the key,
 * to keep. Null for a key that comes another way.
 */
const GIVEN: { [Service in KeyService]: ((organisation: Organisation) => Promise<string>) | null } = {
  luma: null,
  "luma-webhook": lumaWebhookSecret,
  postmark: null,
  "postmark-webhook": null,
  whatsapp: null,
  "whatsapp-account": null,
};

/**
 * Sets up the organisation in hand's key to `service`, one its service
 * gives, as `by`: sees the service has what the key is for, and keeps the
 * key it gives, where that isn't the one kept already. Throws for a key
 * that comes another way, and as the service's binding does.
 */
export async function setUpKey(service: KeyService, organisation: Organisation, by: string): Promise<void> {
  const given = GIVEN[service];
  if (!given) throw new Error(`The site sets up no key to ${service}`);
  const key = await given(organisation);
  if (key !== (await organisationKey(service))) await keepKey(service, key, by);
}

/**
 * How each outside service is set up on its side, for its card, once its
 * main key works: Luma has the calendar's webhook, which signs with the
 * secret the site keeps; Postmark has its streams and webhooks, which
 * send the webhook's user and password the site made; WhatsApp has nothing
 * set up for an organisation, as its webhook is the site's Meta app's.
 */
const SETUPS: {
  [Outside in OutsideWithKeys]: (organisation: Organisation, made: MadeKey[]) => Promise<SetupLine[]>;
} = {
  luma: (organisation) => lumaSetup(organisation),
  postmark: (organisation, made) =>
    postmarkSetup(organisation, made.find((each) => each.service === "postmark-webhook")!.key),
  whatsapp: async () => [],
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
        thatCome(services, "made").map(async (service) => ({ service, key: await madeKey(service, by) })),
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

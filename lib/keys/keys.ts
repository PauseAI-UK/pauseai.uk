import { IMPORT_JOBS, jobsOf, keysOf, type ImportJob } from "@/lib/import-runs";
import type { Organisation } from "@/lib/organisations";
import { TEXT_PROVIDERS } from "@/lib/providers";

// The outside services whose keys are each organisation's own, pasted into
// its Keys page (/staff/admin/keys) and kept encrypted
// (lib/server/organisation-keys.server.ts). Every other key, such as the
// database's or Google's login, is the site's, in the environment.

/**
 * How a key comes to be:
 *
 * - `pasted` by an admin, from the service;
 * - `made` by the site when the Keys page is opened, as a webhook's
 *   password is, for the admin to give the service;
 * - `given` by the service when the site sets up its webhook there, at an
 *   admin's press, as Luma makes the secret its webhook signs with.
 */
export const KEY_COMES = ["pasted", "made", "given"] as const;

export type KeyComes = (typeof KEY_COMES)[number];

/**
 * Each key: the outside service it's for, whose card on the Keys page it's
 * on; the environment variable an organisation that reads its keys from
 * the environment (`environmentKeys`) falls back on; and how it comes to
 * be (KeyComes). How the variable is read, what's asked of the service
 * with the key, and how the site sets up one the service gives, are the
 * server's, each a list that has to name every key here
 * (lib/server/organisation-keys.server.ts, ./checks.server.ts).
 */
const SERVICES = {
  luma: { outside: "luma", variable: "LUMA_API_KEY", comes: "pasted" },
  "luma-webhook": { outside: "luma", variable: "LUMA_WEBHOOK_SECRET", comes: "given" },
  postmark: { outside: "postmark", variable: "POSTMARK_SERVER_TOKEN", comes: "pasted" },
  // Its user and password, as "user:password", which the environment has as POSTMARK_WEBHOOK_USER and this.
  "postmark-webhook": { outside: "postmark", variable: "POSTMARK_WEBHOOK_PASSWORD", comes: "made" },
  // A system user's token, which may reach every WhatsApp account its business portfolio has, so the account is
  // named beside it.
  whatsapp: { outside: "whatsapp", variable: "WHATSAPP_TOKEN", comes: "pasted" },
  "whatsapp-account": { outside: "whatsapp", variable: "WHATSAPP_ACCOUNT_ID", comes: "pasted" },
} as const satisfies Record<string, { outside: string; variable: string; comes: KeyComes }>;

/** An outside service whose keys an organisation keeps, such as Luma, with one card on the Keys page. */
export type OutsideWithKeys = (typeof SERVICES)[keyof typeof SERVICES]["outside"];

/**
 * Which organisations need each outside service's keys: those whose jobs
 * name them (`keys` in JOBS, lib/import-runs.ts), as Luma's are; every
 * organisation, as Postmark's are, which sends every email the site sends
 * for it, its staff's alerts among them; or those whose texts go by it
 * (`keys` in TEXT_PROVIDERS, lib/providers.ts), as WhatsApp's are.
 */
const NEEDED_BY: Record<OutsideWithKeys, "its jobs" | "every organisation" | "its texts"> = {
  luma: "its jobs",
  postmark: "every organisation",
  whatsapp: "its texts",
};

/** Whether `organisation` needs the keys of `outside` (NEEDED_BY), apart from its jobs'. */
function neededAnyway(organisation: Organisation, outside: OutsideWithKeys): boolean {
  const needed = NEEDED_BY[outside];
  if (needed === "its texts")
    return !!organisation.texts && TEXT_PROVIDERS[organisation.texts.provider].keys === outside;
  return needed === "every organisation";
}

export type KeyService = keyof typeof SERVICES;

/** The services, in the Keys page's order. */
export const KEY_SERVICES = Object.keys(SERVICES) as KeyService[];

/** The environment variable a service's key falls back on. */
export function variableOf(service: KeyService): string {
  return SERVICES[service].variable;
}

/** How a service's key comes to be (KeyComes). */
export function comesOf(service: KeyService): KeyComes {
  return SERVICES[service].comes;
}

/** Those of `services` whose key comes to be as `comes`. */
export function thatCome(services: readonly KeyService[], comes: KeyComes): KeyService[] {
  return services.filter((service) => comesOf(service) === comes);
}

/**
 * The services an organisation's Keys page asks for: those a job it runs
 * needs, those every organisation needs, and those its texts go by (NEEDED_BY).
 */
export function servicesOf(organisation: Organisation): KeyService[] {
  const needed = new Set(jobsOf(organisation).flatMap(keysOf));
  return KEY_SERVICES.filter((service) => needed.has(service) || neededAnyway(organisation, SERVICES[service].outside));
}

/** The services an organisation's Keys page asks for, each outside service's together, in the page's order. */
export function servicesByOutside(organisation: Organisation): [OutsideWithKeys, KeyService[]][] {
  return [...Map.groupBy(servicesOf(organisation), (service) => SERVICES[service].outside)];
}

/**
 * The job that uses an outside service's keys, whose page its card on the
 * Keys page links to: the first that needs one of them, or none, for a
 * service needed for more than a job.
 */
export function jobOfOutside(outside: OutsideWithKeys): ImportJob | undefined {
  if (NEEDED_BY[outside] !== "its jobs") return undefined;
  return IMPORT_JOBS.find((job) => keysOf(job).some((service) => SERVICES[service].outside === outside));
}

/** Where Luma sends an organisation's calendar's webhook: its own address, which serves it as every address does (lib/site-hosts.ts). */
export function lumaWebhookAddress(organisation: Organisation): string {
  return new URL("/api/luma/webhook", organisation.origin).href;
}

/**
 * The types of webhook the site handles, as Luma names them
 * (lib/events/luma-webhooks.server.ts), which the calendar's webhook has
 * to send.
 */
export const LUMA_WEBHOOK_TYPES = ["calendar.person.unsubscribed", "calendar.person.subscribed"] as const;

/**
 * Where Postmark sends an organisation's bounces, spam complaints and
 * deliveries: its own address, which serves the route as every address
 * does (lib/site-hosts.ts). The webhook's user and password go in
 * Postmark's Basic auth credentials beside it
 * (https://postmarkapp.com/developer/webhooks/webhooks-overview).
 */
export function postmarkWebhookAddress(organisation: Organisation): string {
  return new URL("/api/postmark/bounce", organisation.origin).href;
}

/**
 * Where an admin finds each key: Luma's list of the calendars they manage,
 * and Postmark's of the account's servers, to choose the organisation's
 * among; Meta's Business settings, with its system users, for WhatsApp's
 * token; and Meta's list of apps, whose API Setup shows the account's ID.
 */
export const KEYS_FOUND_AT: Record<KeyService, string> = {
  luma: "https://luma.com/home/calendars",
  "luma-webhook": "https://luma.com/home/calendars",
  postmark: "https://account.postmarkapp.com/servers",
  "postmark-webhook": "https://account.postmarkapp.com/servers",
  whatsapp: "https://business.facebook.com/settings/",
  "whatsapp-account": "https://developers.facebook.com/apps/",
};

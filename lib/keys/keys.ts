import { IMPORT_JOBS, jobsOf, keysOf, type ImportJob } from "@/lib/import-runs";
import { ORGANISATIONS, servesApi, type Organisation } from "@/lib/organisations";

// The outside services whose keys are each organisation's own, pasted into
// its Keys page (/staff/admin/keys) and kept encrypted
// (lib/server/organisation-keys.server.ts). Every other key, such as the
// database's or Google's login, is the site's, in the environment.

/**
 * Each key: the outside service it's for, whose card on the Keys page it's
 * on, and the environment variable an organisation that reads its keys
 * from the environment (`environmentKeys`) falls back on. The jobs that
 * need it name it (`keys` in JOBS, lib/import-runs.ts), which says whether
 * an organisation asks for it. How the variable is read, and what's asked
 * of the service with the key, are the server's, each a list that has to
 * name every key here (lib/server/organisation-keys.server.ts,
 * ./checks.server.ts).
 */
const SERVICES = {
  luma: { outside: "luma", variable: "LUMA_API_KEY" },
  "luma-webhook": { outside: "luma", variable: "LUMA_WEBHOOK_SECRET" },
} as const satisfies Record<string, { outside: string; variable: string }>;

/** An outside service whose keys an organisation keeps, such as Luma, with one card on the Keys page. */
export type OutsideWithKeys = (typeof SERVICES)[keyof typeof SERVICES]["outside"];

export type KeyService = keyof typeof SERVICES;

/** The services, in the Keys page's order. */
export const KEY_SERVICES = Object.keys(SERVICES) as KeyService[];

/** The environment variable a service's key falls back on. */
export function variableOf(service: KeyService): string {
  return SERVICES[service].variable;
}

/** The services an organisation's Keys page asks for: those a job it runs needs. */
export function servicesOf(organisation: Organisation): KeyService[] {
  const needed = new Set(jobsOf(organisation).flatMap(keysOf));
  return KEY_SERVICES.filter((service) => needed.has(service));
}

/** The services an organisation's Keys page asks for, each outside service's together, in the page's order. */
export function servicesByOutside(organisation: Organisation): [OutsideWithKeys, KeyService[]][] {
  return [...Map.groupBy(servicesOf(organisation), (service) => SERVICES[service].outside)];
}

/** The job that uses an outside service's keys, whose page its card on the Keys page links to: the first that needs one of them. */
export function jobOfOutside(outside: OutsideWithKeys): ImportJob {
  return IMPORT_JOBS.find((job) => keysOf(job).some((service) => SERVICES[service].outside === outside))!;
}

/** Where Luma sends each calendar's webhook: the one address for every organisation, at the one that serves the API. */
export function lumaWebhookAddress(): string {
  return new URL("/api/luma/webhook", ORGANISATIONS.find(servesApi)!.origin).href;
}

/** Luma's list of the calendars someone manages, to find the organisation's among. */
export const LUMA_CALENDARS = "https://luma.com/home/calendars";

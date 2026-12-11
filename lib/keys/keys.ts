import { jobsOf, type ImportJob } from "@/lib/import-runs";
import { ORGANISATIONS, servesApi, type Organisation } from "@/lib/organisations";

// The outside services whose keys are each organisation's own, pasted into
// its Keys page (/staff/admin/keys) and kept encrypted
// (lib/server/organisation-keys.server.ts). Every other key, such as the
// database's or Google's login, is the site's, in the environment.

/**
 * Each key: the outside service it's for, whose card on the Keys page it's
 * on, the environment variable an organisation that reads its keys from
 * the environment (`environmentKeys`) falls back on, and the job that needs
 * it, which says whether an organisation asks for it.
 */
const SERVICES = {
  luma: { outside: "luma", variable: "LUMA_API_KEY", job: "import-luma" },
  "luma-webhook": { outside: "luma", variable: "LUMA_WEBHOOK_SECRET", job: "import-luma" },
} as const satisfies Record<string, { outside: string; variable: string; job: ImportJob }>;

/** An outside service whose keys an organisation keeps, such as Luma, with one card on the Keys page. */
export type OutsideService = (typeof SERVICES)[keyof typeof SERVICES]["outside"];

export type KeyService = keyof typeof SERVICES;

/** The services, in the Keys page's order. */
const KEY_SERVICES = Object.keys(SERVICES) as KeyService[];

/** The environment variable a service's key falls back on. */
export function variableOf(service: KeyService): string {
  return SERVICES[service].variable;
}

/** The services an organisation's Keys page asks for: those a job it runs needs. */
export function servicesOf(organisation: Organisation): KeyService[] {
  const jobs = jobsOf(organisation);
  return KEY_SERVICES.filter((service) => jobs.includes(SERVICES[service].job));
}

/** The services an organisation's Keys page asks for, each outside service's together, in the page's order. */
export function servicesByOutside(organisation: Organisation): [OutsideService, KeyService[]][] {
  return [...Map.groupBy(servicesOf(organisation), (service) => SERVICES[service].outside)];
}

/** The job that uses an outside service's keys, whose page its card on the Keys page links to. */
export function jobOfOutside(outside: OutsideService): ImportJob {
  return Object.values(SERVICES).find((service) => service.outside === outside)!.job;
}

/** Where Luma sends each calendar's webhook: the one address for every organisation, at the one that serves the API. */
export function lumaWebhookAddress(): string {
  return new URL("/api/luma/webhook", ORGANISATIONS.find(servesApi)!.origin).href;
}

/** Luma's list of the calendars someone manages, to find one by before its key is known. */
export const LUMA_CALENDARS = "https://luma.com/home/calendars";

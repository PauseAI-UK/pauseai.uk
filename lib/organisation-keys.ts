import type { ImportJob } from "./import-runs";
import { jobsOf } from "./import-runs";
import type { Organisation } from "./organisations";

// The outside services whose keys are each organisation's own, pasted into
// its Keys page (/staff/admin/keys) and kept encrypted
// (lib/server/organisation-keys.server.ts). Every other key, such as the
// database's or Google's login, is the site's, in the environment.

/**
 * Each service: the environment variable an organisation that reads its
 * keys from the environment (`environmentKeys`) falls back on, and the job
 * that needs it, which says whether an organisation asks for it.
 */
const SERVICES = {
  luma: { variable: "LUMA_API_KEY", job: "import-luma" },
  "luma-webhook": { variable: "LUMA_WEBHOOK_SECRET", job: "import-luma" },
} as const satisfies Record<string, { variable: string; job: ImportJob }>;

export type KeyService = keyof typeof SERVICES;

/** The services, in the Keys page's order. */
export const KEY_SERVICES = Object.keys(SERVICES) as KeyService[];

/** The environment variable a service's key falls back on. */
export function variableOf(service: KeyService): string {
  return SERVICES[service].variable;
}

/** The services an organisation's Keys page asks for: those a job it runs needs. */
export function servicesOf(organisation: Organisation): KeyService[] {
  const jobs = jobsOf(organisation);
  return KEY_SERVICES.filter((service) => jobs.includes(SERVICES[service].job));
}

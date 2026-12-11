import "server-only";
import type { KeyService } from "@/lib/organisation-keys";
import type { Organisation } from "@/lib/organisations";
import { logChange } from "./audit.server";
import { config } from "./config.server";
import { query, transaction } from "./db.server";
import { currentOrganisation } from "./organisation.server";
import { seal, unseal } from "./sealed.server";

// Each organisation's keys to outside services (lib/organisation-keys.ts):
// rows of organisation_keys, which an admin pastes into its Keys page,
// encrypted with ORG_KEYS_KEY, so a copy of the database can't use them. A
// key can be replaced there, never read back. An organisation that reads
// its keys from the environment (`environmentKeys`), and every
// organisation in a build on fixture data, falls back on the environment's
// for a service it has none pasted for.

/** How long a key read is kept in this process, so a job's many calls to a service read it once. */
const KEPT_MS = 60_000;

const kept = new Map<string, { key: string | undefined; until: number }>();

/** The key in the environment for `service`, as config reads it. */
function fromEnvironment(service: KeyService): string | undefined {
  return service === "luma" ? config.lumaApiKey : config.lumaWebhookSecret;
}

/** Whether `organisation` falls back on the environment's keys. */
function readsEnvironment(organisation: Organisation): boolean {
  return organisation.environmentKeys || config.fixtures;
}

/** The pasted key's row for `service`, at the organisation in hand, if one was pasted. */
async function pastedRow(service: KeyService) {
  const [row] = await query<{ secret: Buffer; setBy: string; setAt: Date }>(
    `SELECT secret, set_by AS "setBy", set_at AS "setAt" FROM organisation_keys WHERE service = $1`,
    [service],
  );
  return row;
}

/**
 * The organisation in hand's key to `service`: the one pasted into its Keys
 * page, else the environment's where it reads that, else none. Throws if
 * the pasted one can't be decrypted, as when ORG_KEYS_KEY has changed.
 */
export async function organisationKey(service: KeyService): Promise<string | undefined> {
  const organisation = await currentOrganisation();
  const name = `${organisation.id}:${service}`;
  const known = kept.get(name);
  if (known && known.until > Date.now()) return known.key;
  const row = await pastedRow(service);
  const key = row
    ? unseal(row.secret, "ORG_KEYS_KEY", config.orgKeysKey)
    : readsEnvironment(organisation)
      ? fromEnvironment(service)
      : undefined;
  kept.set(name, { key, until: Date.now() + KEPT_MS });
  return key;
}

/** Forgets the keys this process has read, as a pasted key replaces one. */
export function forgetKeys(): void {
  kept.clear();
}

/**
 * Where the organisation in hand's key to `service` comes from: pasted,
 * by whom and when; the environment's; or nowhere.
 */
export type KeySource = { from: "pasted"; by: string; at: Date } | { from: "environment" } | { from: "none" };

export async function keySource(service: KeyService): Promise<KeySource> {
  const row = await pastedRow(service);
  if (row) return { from: "pasted", by: row.setBy, at: row.setAt };
  return readsEnvironment(await currentOrganisation()) && fromEnvironment(service)
    ? { from: "environment" }
    : { from: "none" };
}

/** Keeps `key` as the organisation in hand's key to `service`, encrypted, replacing any, as `by`. */
export async function pasteKey(service: KeyService, key: string, by: string): Promise<void> {
  const secret = seal(key, "ORG_KEYS_KEY", config.orgKeysKey);
  await transaction(async (db) => {
    await query(
      `INSERT INTO organisation_keys (service, secret, set_by) VALUES ($1, $2, $3)
       ON CONFLICT (org_id, service) DO UPDATE SET secret = excluded.secret, set_by = excluded.set_by, set_at = now()`,
      [service, secret, by],
      db,
    );
    await logChange(by, "set organisation key", { service }, db);
  });
  forgetKeys();
}

import "server-only";
import { randomBytes } from "node:crypto";
import type { KeyService } from "@/lib/keys/keys";
import { logChange } from "@/lib/server/audit.server";
import { config } from "@/lib/server/config.server";
import { query, transaction } from "@/lib/server/db.server";
import { flowDatabase } from "@/lib/server/flow-database.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { seal, unseal } from "@/lib/server/sealed.server";

// Each organisation's keys to outside services (lib/keys/keys.ts):
// rows of organisation_keys, which an admin pastes into its Keys page, or
// the site makes or is given there, encrypted with ORG_KEYS_KEY, so a copy
// of the database can't use them. A key can be replaced there, never read
// back. An organisation that reads
// its keys from the environment (`environmentKeys`) falls back on the
// environment's for a service it has none pasted for, in a build on
// fixture data too, where the environment's are the fakes'.

/** How long a key read is kept in this process, so a job's many calls to a service read it once. */
const KEPT_MS = 60_000;

/**
 * The keys read, by the database they were read from, the organisation and
 * the service. A fixture build serves the storyboard's flows at once, each
 * with a database of its own (flow-database.server.ts), so one flow's key is
 * never another's.
 */
const kept = new Map<string, { key: string | undefined; until: number }>();

/**
 * How each service's key is read from the environment, as config reads its
 * variable (variableOf() in lib/keys/keys.ts names it): one for every
 * service, so a new one says where its own is.
 */
const FROM_ENVIRONMENT: { [Service in KeyService]: () => string | undefined } = {
  luma: () => config.lumaApiKey,
  "luma-webhook": () => config.lumaWebhookSecret,
  postmark: () => config.postmarkServerToken,
  // Its user and its password, which a webhook's call needs both of.
  "postmark-webhook": () => {
    const { postmarkWebhookUser: user, postmarkWebhookPassword: password } = config;
    return user && password ? `${user}:${password}` : undefined;
  },
  whatsapp: () => config.whatsappToken,
  "whatsapp-account": () => config.whatsappAccountId,
};

/** The key in the environment for `service`, as config reads it. */
export function environmentKey(service: KeyService): string | undefined {
  return FROM_ENVIRONMENT[service]();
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
  const database = config.fixtures ? await flowDatabase() : undefined;
  const name = `${database ?? ""}:${organisation.id}:${service}`;
  const known = kept.get(name);
  if (known && known.until > Date.now()) return known.key;
  const row = await pastedRow(service);
  const key = row
    ? unseal(row.secret, "ORG_KEYS_KEY", config.orgKeysKey)
    : organisation.environmentKeys
      ? environmentKey(service)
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
  return (await currentOrganisation()).environmentKeys && environmentKey(service)
    ? { from: "environment" }
    : { from: "none" };
}

/** Keeps `key` as the organisation in hand's key to `service`, encrypted, replacing any, as `by`. */
export async function keepKey(service: KeyService, key: string, by: string): Promise<void> {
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

/**
 * The organisation in hand's key to `service`, a key the site makes
 * (comesOf() in lib/keys/keys.ts), as a webhook's user and password are:
 * the one it has, else a new one, made and kept as `by`, a user "postmark"
 * and a random password, as "user:password", but a fixed one in a fixture
 * build. Made once: a second made at
 * the same moment, as by two admins opening the page, keeps the first.
 */
export async function madeKey(service: KeyService, by: string): Promise<string> {
  const known = await organisationKey(service);
  if (known) return known;
  // A fixture build's is the same every run, so the storyboard's pictures of it are.
  const password = config.fixtures ? "fixture-made-password" : randomBytes(24).toString("base64url");
  const made = `postmark:${password}`;
  const secret = seal(made, "ORG_KEYS_KEY", config.orgKeysKey);
  await transaction(async (db) => {
    const kept = await query(
      `INSERT INTO organisation_keys (service, secret, set_by) VALUES ($1, $2, $3)
       ON CONFLICT (org_id, service) DO NOTHING RETURNING service`,
      [service, secret, by],
      db,
    );
    if (kept.length > 0) await logChange(by, "make organisation key", { service }, db);
  });
  forgetKeys();
  return (await organisationKey(service))!;
}

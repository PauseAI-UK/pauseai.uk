import "server-only";
import type { AuditAction, AuditDetails } from "@/lib/audit-events";
import { query, type Queryable } from "./db.server";

// Who changed what: every change from the staff interface, and each sync,
// which every feature logs. The log's page reads it (lib/oversight/audit-log.server.ts).

/** A row of the log as it's read: an action it may not know, with the details logged (lib/audit-events.ts says what each holds). */
export type AuditEntry = { id: number; at: Date; actor: string; action: string; details: Record<string, unknown> };

/** A campaign's title by its slug, for the campaigns an entry names (CAMPAIGN_TITLES). */
export type CampaignTitles = Record<string, string>;

/**
 * The titles of the campaigns entry `a` names only by slug, as SQL: a status
 * set before asks, logged by campaign, and a campaign as a changed field,
 * before and after. None for a campaign since deleted, which is shown by
 * its slug.
 */
export const CAMPAIGN_TITLES = `(SELECT coalesce(json_object_agg(c.slug, c.title), '{}') FROM campaigns c
  WHERE c.slug IN (a.details->>'campaign', a.details#>>'{changed,campaign,0}', a.details#>>'{changed,campaign,1}'))`;

/** An action and its details, as AuditDetails pairs them, and the transaction to log in, if any. */
type LogArgs = { [A in keyof AuditDetails]: [action: A, details: AuditDetails[A], db?: Queryable] }[keyof AuditDetails];

/** `actor` is a staff email, or "sync". Pass `db` to log inside a transaction. */
export async function logChange(actor: string, ...[action, details, db]: LogArgs): Promise<void> {
  await query(
    "INSERT INTO audit_log (actor, action, details) VALUES ($1, $2, $3)",
    [actor, action, JSON.stringify(details)],
    db,
  );
}

/** Actions as a list of SQL strings, for `action IN (…)` or `ARRAY[…]`. */
export function auditActions(...actions: AuditAction[]): string {
  return actions.map((action) => `'${action}'`).join(", ");
}

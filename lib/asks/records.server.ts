import "server-only";
import { cache } from "react";
import { askSlug, NAMED_ASKS, NOT_ASK_SLUGS, type AskKind } from "./asks";
import { answerSql } from "./invited";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction, type Queryable } from "@/lib/server/db.server";

// The asks and campaigns in the database (lib/asks/asks.ts), for the staff
// interface. Staff add, change and delete asks; a migration adds each
// campaign, and the asks the code names.

export type Ask = {
  slug: string;
  title: string;
  kind: AskKind;
  /** yyyy-mm-dd, the event's or the letter's. */
  date: string;
  /** Where to read the letter or see the event: a path of ours, or another site's page. */
  url: string | null;
};

/** A campaign's row: its title, and the ask it makes, if any. */
export type CampaignRow = { slug: string; title: string; ask: string | null };

/** An ask's own columns, from the asks table as `a`. */
export const ASK_COLUMNS = `a.slug, a.title, a.kind, to_char(a.date, 'YYYY-MM-DD') AS date, a.url`;

/** Every ask, newest first. */
export const listAsks = cache(async function listAsks(): Promise<Ask[]> {
  return query<Ask>(`SELECT ${ASK_COLUMNS} FROM asks a ORDER BY a.date DESC, a.title`);
});

/** The title of the ask with `slug`, for its page's metadata, which needs no more of it; or undefined for none. */
export async function askTitle(slug: string): Promise<string | undefined> {
  const [ask] = await query<{ title: string }>("SELECT title FROM asks WHERE slug = $1", [slug]);
  return ask?.title;
}

/** Every campaign, by title. */
export async function listCampaigns(): Promise<CampaignRow[]> {
  return query<CampaignRow>("SELECT slug, title, ask FROM campaigns ORDER BY title");
}

/** What staff give for an ask: everything but its slug, which is made from its title and date. */
export type AskInput = Omit<Ask, "slug">;

/** Why an ask wasn't saved or deleted: its kind while it has answers, one the code names or one in use, deleted. */
export type AskRefusal = "named" | "kind-in-use" | "in-use" | "gone";

/** An ask saved or deleted, or why not. */
export type AskChange = { saved: true; slug: string } | { saved: false; reason: AskRefusal };

/** What refers to an ask: answers to it, and the rest, which are campaigns, mailings and those staff marked invited. */
async function uses(slug: string, db?: Queryable): Promise<{ answers: number; others: number }> {
  const [row] = await query<{ answers: number; others: number }>(
    `SELECT (SELECT count(*)::int FROM ask_statuses WHERE ask = $1 AND ${answerSql("status")}) AS answers,
       (SELECT count(*)::int FROM campaigns WHERE ask = $1) + (SELECT count(*)::int FROM mailings WHERE ask = $1)
         + (SELECT count(*)::int FROM ask_statuses WHERE ask = $1 AND NOT ${answerSql("status")}) AS others`,
    [slug],
    db,
  );
  return row;
}

/**
 * Adds an ask, as `by`, its slug made from its title and date, with a
 * number after it if that's taken. Logs it.
 */
export async function addAsk(input: AskInput, by: string): Promise<AskChange> {
  return transaction(async (db) => {
    const base = askSlug(input.title, input.date);
    const taken = await query<{ slug: string }>(
      "SELECT slug FROM asks WHERE slug = $1 OR slug LIKE $1 || '-%'",
      [base],
      db,
    );
    let slug = base;
    for (let n = 2; NOT_ASK_SLUGS.includes(slug) || taken.some((row) => row.slug === slug); n++) slug = `${base}-${n}`;
    await query(
      "INSERT INTO asks (slug, title, kind, date, url) VALUES ($1, $2, $3, $4, $5)",
      [slug, input.title, input.kind, input.date, input.url],
      db,
    );
    await logChange(by, "add ask", { slug, ...input }, db);
    return { saved: true, slug };
  });
}

/**
 * Changes an ask, as `by`, but for its slug; not its kind while anyone has
 * an answer to it. Those staff marked invited follow its kind, by the
 * table's foreign key. Logs it.
 */
export async function editAsk(slug: string, input: AskInput, by: string): Promise<AskChange> {
  return transaction(async (db) => {
    const [ask] = await query<{ kind: string }>("SELECT kind FROM asks WHERE slug = $1 FOR UPDATE", [slug], db);
    if (!ask) return { saved: false, reason: "gone" };
    if (ask.kind !== input.kind && (await uses(slug, db)).answers > 0) return { saved: false, reason: "kind-in-use" };
    await query(
      "UPDATE asks SET title = $2, kind = $3, date = $4, url = $5 WHERE slug = $1",
      [slug, input.title, input.kind, input.date, input.url],
      db,
    );
    await logChange(by, "edit ask", { slug, ...input }, db);
    return { saved: true, slug };
  });
}

/** Deletes an ask, as `by`, while nothing refers to it; never one the code names. Logs it. */
export async function deleteAsk(slug: string, by: string): Promise<AskChange> {
  if (NAMED_ASKS.includes(slug)) return { saved: false, reason: "named" };
  return transaction(async (db) => {
    const [ask] = await query<Ask>(`SELECT ${ASK_COLUMNS} FROM asks a WHERE a.slug = $1 FOR UPDATE`, [slug], db);
    if (!ask) return { saved: false, reason: "gone" };
    const used = await uses(slug, db);
    if (used.answers + used.others > 0) return { saved: false, reason: "in-use" };
    await query("DELETE FROM asks WHERE slug = $1", [slug], db);
    await logChange(by, "delete ask", ask, db);
    return { saved: true, slug };
  });
}

/** One ask, if there is one, with whether the code names it, and whether staff can change its kind or delete it. */
export const askToEdit = cache(async function askToEdit(
  slug: string,
): Promise<(Ask & { named: boolean; kindFixed: boolean; deletable: boolean }) | undefined> {
  const [ask] = await query<Ask>(`SELECT ${ASK_COLUMNS} FROM asks a WHERE a.slug = $1`, [slug]);
  if (!ask) return undefined;
  const used = await uses(slug);
  const named = NAMED_ASKS.includes(slug);
  return { ...ask, named, kindFixed: used.answers > 0, deletable: !named && used.answers + used.others === 0 };
});

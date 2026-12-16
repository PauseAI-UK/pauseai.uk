import "server-only";
import { importPath, type ImportJob } from "@/lib/import-runs";
import { jobTitle } from "@/lib/import-runs-copy";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { config } from "@/lib/server/config.server";
import { query } from "@/lib/server/db.server";
import { runWentWrong } from "@/lib/server/import-runs.server";
import { gmailMessageLink } from "./gmail-links";
import type { OpenNotification } from "./notify.server";

// What a notification's words need, looked up by what it's about: its
// blocked address, mailing, campaign, event on Luma, Gmail or job. Each kind picks the
// lookup of its column (OpenKind in notify.server.ts). Each comes back null
// once what it's about is gone, so a strip or a retried email before the
// sweep says nothing.

/** A politician in office at the blocked address `b`. */
export const POLITICIAN_AT = "JOIN notable_people p ON p.email_lower = b.address AND p.status = 'in_office'";

/**
 * A blocked address's politician in office, the first if several share it,
 * by their ID and name, what the mail server said, and for a bounce read from a Gmail mailbox, a
 * link to it there. Null once it's unblocked or no politician's in office.
 */
export async function blockedPolitician({ blockedAddress }: OpenNotification) {
  const [blocked] = await query<{
    id: number;
    name: string;
    reason: string;
    account: string | null;
    gmailId: string | null;
  }>(
    `SELECT p.id::int, p.name, pr.reason, pr.details->>'account' AS account, pr.gmail_message_id AS "gmailId"
     FROM email_blocks b JOIN email_problems pr ON pr.id = b.problem_id ${POLITICIAN_AT}
     WHERE b.address = $1 ORDER BY p.id LIMIT 1`,
    [blockedAddress],
  );
  if (!blocked) return null;
  return {
    id: blocked.id,
    name: blocked.name,
    address: blockedAddress!,
    reason: blocked.reason,
    bounce: blocked.account && blocked.gmailId ? gmailMessageLink(blocked.account, blocked.gmailId) : null,
  };
}

/** A mailing's or broadcast's title, and whether it went by email or text. */
export async function mailingOf({ mailingId }: OpenNotification) {
  const [mailing] = await query<{ id: number; title: string; channel: "email" | "text" }>(
    "SELECT id::int, title, channel FROM mailings WHERE id = $1",
    [mailingId],
  );
  return mailing;
}

/** A campaign's slug and title. */
export async function campaignOf({ campaignSlug }: OpenNotification) {
  const [campaign] = await query<{ slug: string; title: string }>("SELECT slug, title FROM campaigns WHERE slug = $1", [
    campaignSlug,
  ]);
  return campaign;
}

/** A conference's slug and name. */
export async function conferenceOf({ conferenceId }: OpenNotification) {
  const [conference] = await query<{ id: number; slug: string; name: string }>(
    "SELECT id::int, slug, name FROM conferences WHERE id = $1",
    [conferenceId],
  );
  return conference;
}

/** An event on Luma: its name, when, where, address and tags. Null once it's passed or gone from the calendar. */
export async function lumaEvent({ lumaEventId }: OpenNotification) {
  const [event] = await query<{
    id: string;
    name: string;
    startAt: Date;
    timeZone: string | null;
    city: string | null;
    url: string;
    tags: string[];
  }>(
    `SELECT id, name, start_at AS "startAt", time_zone AS "timeZone", city, 'https://luma.com/' || url AS url, tags FROM luma_events
     WHERE id = $1 AND start_at > now() AND removed_at IS NULL`,
    [lumaEventId],
  );
  return event;
}

/** A staff account whose Gmail is disconnected, and whether it's the letters inbox. Null once it's connected again. */
export async function disconnectedGmail({ gmailAccount }: OpenNotification) {
  const [row] = await query("SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM gmail_connections WHERE email = $1)", [
    gmailAccount,
  ]);
  return row ? { account: gmailAccount!, lettersInbox: gmailAccount === config.lettersInbox } : null;
}

/** A job: its title, its page, and how its newest run went wrong, if it did. */
export async function jobOf({ facts }: Pick<OpenNotification, "facts">) {
  const job: ImportJob = facts.job!;
  const title = jobTitle(job, await currentOrganisation());
  return { job, title, path: importPath(job), wrong: await runWentWrong(job) };
}

import "server-only";
import { createHash } from "node:crypto";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { emailProblems } from "@/lib/email/copy";
import { send } from "@/lib/email/sending.server";
import { siteMailbox } from "@/lib/organisations";
import { query, type Queryable } from "@/lib/server/db.server";
import { problem } from "@/lib/server/problems.server";
import { randomId } from "@/lib/server/random-id.server";
import { currentSite } from "@/lib/site-url.server";
import { normaliseAddress } from "./opt-outs.server";

// What other features ask of the contact preferences: a link to the page,
// made for a broadcast's copy, a WhatsApp stop's answer or a fixture build,
// and checked by its hash; and the notice that emails one after a sign-up.
// The page's own code, what it shows and what its forms do, is in
// ./email-settings.server.ts.

/** How long a link to the page asked for, or sent after a sign-up, works. */
export const LINK_DAYS = 7;
/** How long the page works from a copy's unsubscribe link, after the copy went. */
export const PAGE_DAYS = 30;
/** How long a link for a number works, as no fresh one can be emailed to it. */
const NUMBER_LINK_DAYS = 30;

/** What's kept of a link's token: its hash, so the database alone can't open anyone's page. */
export const hashOf = (token: string): string => createHash("sha256").update(token).digest("hex");

/**
 * A new link to the page for a number alone, its texts and calls, working
 * for NUMBER_LINK_DAYS: its path. Sent only to the number, in answer to a
 * stop, so it proves the number is theirs.
 */
export function newNumberLink(number: string): Promise<string> {
  return newSettingsLink(number, undefined, NUMBER_LINK_DAYS);
}

/** A new link to the page for `address`, working for LINK_DAYS, or `days`: its path. */
export async function newSettingsLink(address: string, db?: Queryable, days = LINK_DAYS): Promise<string> {
  const to = normaliseAddress(address);
  // The address and how many it's had: a different seed for each link.
  const token = (
    await randomId(24, async () => {
      const [{ count }] = await query<{ count: number }>(
        "SELECT count(*)::int AS count FROM preference_links WHERE address = $1",
        [to],
        db,
      );
      return `settings ${to} ${count}`;
    })
  ).toString("base64url");
  await query(
    `INSERT INTO preference_links (token_hash, address, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`,
    [hashOf(token), to, days],
    db,
  );
  return `/contact-preferences/${token}`;
}

/** How long after one notice of "No bulk emails" the same address can be sent another. */
export const NOTICE_DAYS = 30;

/**
 * Emails the person on a form entry who ticked its box to hear from us but
 * has "No bulk emails", once a sign-up, and once in NOTICE_DAYS however many
 * they make: what happened, where (`where`, in the person's words), and a
 * link to lift it. Nobody with "Do not email", nor a blocked address, gets
 * it, nor anyone with no hold. Says whether it sent. A failure is reported,
 * not thrown, so the sign-up it follows goes on.
 */
export async function sendBulkNotice(entryId: number, where: string): Promise<boolean> {
  try {
    return await bulkNotice(entryId, where);
  } catch (error) {
    problem(emailProblems.sendFailed({ purpose: "bulk-notice" }), error);
    return false;
  }
}

async function bulkNotice(entryId: number, where: string): Promise<boolean> {
  // Asked first: a build that can't say its own address can't link to the page, and marks no entry as told.
  const site = await currentSite();
  const [entry] = await query<{ email: string }>(
    `UPDATE form_entries f SET bulk_notice_at = now()
     WHERE f.id = $1 AND f.contact_consent AND f.bulk_notice_at IS NULL
       AND EXISTS (SELECT 1 FROM contact_permission('newsletter', 'email', f.email_lower) d
                   WHERE d.reason = 'no-bulk-email')
       AND NOT EXISTS (SELECT 1 FROM email_sends s WHERE s.purpose = 'bulk-notice' AND s.address = f.email_lower
                       AND s.at > now() - make_interval(days => $2))
     RETURNING f.email_lower AS email`,
    [entryId, NOTICE_DAYS],
  );
  if (!entry) return false;
  const link = site.url(await newSettingsLink(entry.email)).toString();
  const { organisation } = site;
  const sent = await send(
    {
      From: `${organisation.name} <${siteMailbox(organisation, "hello")}>`,
      To: entry.email,
      Subject: emailSettingsCopy.bulkNotice.subject(organisation.name),
      TextBody: emailSettingsCopy.bulkNotice.body(organisation.name, where, link, LINK_DAYS),
    },
    "bulk-notice",
  );
  if (sent.sent) return true;
  switch (sent.why) {
    // The try is logged, whatever became of it, so none follows for NOTICE_DAYS: one that may have gone isn't sent twice.
    case "blocked":
    case "refused":
    case "later":
    case "may-have-gone":
      return false;
  }
}

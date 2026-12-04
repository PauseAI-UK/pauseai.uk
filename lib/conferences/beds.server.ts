import "server-only";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { site } from "@/lib/content/site";
import { send } from "@/lib/email/sending.server";
import { watch } from "@/lib/email/watchers.server";
import { refused, type FormResult } from "@/lib/form-result";
import { logChange } from "@/lib/server/audit.server";
import { query } from "@/lib/server/db.server";
import { randomId } from "@/lib/server/random-id.server";
import { siteUrl } from "@/lib/site-url.server";
import { hashOf } from "@/lib/supporters/email-settings.server";
import { conferenceEmailsCopy } from "./sent-copy";
import { countConferenceWaiting } from "./waiting.server";
import type { PlaceDecision } from "./waiting";

// A bed at a conference, which only its form asks for and only the site
// decides: staff approve or decline it on the conference's review, and the
// site emails the person. Someone whose bed is approved gets their own link
// to the conference's nights form, which carries a random token; the
// sign-up keeps only its hash.

/** The path of the nights form for conference `slug` that `token` opens: the conference's own page has it. */
export function nightsPath(slug: string, token: string): string {
  return `/${slug}/nights/${token}`;
}

/**
 * Approves or declines the bed sign-up `signup` waits for, one of
 * conference `slug`'s, for staff member `by`: keeps the decision, and for
 * an approval a new link to the nights form; emails the person what was
 * decided, with that link; logs it, starts `by` watching the conference,
 * and counts its people waiting again. An email that doesn't go is
 * reported where it's sent, and the decision stands. Refused for a bed
 * that isn't waiting any more.
 */
export async function decideBed(
  slug: string,
  signup: number,
  decision: PlaceDecision,
  by: string,
): Promise<FormResult<"gone">> {
  // The same token each time in a fixture build, so the storyboard's links are the same each run.
  const token = (await randomId(18, () => `nights ${signup}`)).toString("base64url");
  const [decided] = await query<{ conference: number; name: string; email: string; title: string }>(
    `UPDATE conference_signups s
     SET bed = $3, bed_decided_by = $4, bed_decided_at = now(),
       nights_link_hash = CASE WHEN $3 = 'approved' THEN $5 END
     FROM conferences c, form_entries f
     WHERE s.id = $2 AND c.id = s.conference_id AND c.slug = $1 AND f.id = s.entry_id AND s.bed = 'waiting'
     RETURNING c.id::int AS conference, f.name, f.email, c.name AS title`,
    [slug, signup, decision, by, hashOf(token)],
  );
  if (!decided) return refused("gone");
  const emails = conferenceEmailsCopy;
  await send(
    {
      // From the address people write to us at, as the email that we have their request is, so a reply reaches someone.
      From: `${emailSettingsCopy.fromName} <${site.contactEmail}>`,
      To: decided.email,
      ...(decision === "approved"
        ? {
            Subject: emails.bedApproved.subject(decided.title),
            TextBody: emails.bedApproved.body({
              name: decided.name,
              conference: decided.title,
              link: siteUrl(nightsPath(slug, token), undefined).toString(),
            }),
          }
        : {
            Subject: emails.bedDeclined.subject(decided.title),
            TextBody: emails.bedDeclined.body({ name: decided.name, conference: decided.title }),
          }),
    },
    "conference-notice",
  );
  await logChange(by, "decide conference bed", { slug, signup, decision });
  await watch({ conference: decided.conference }, by, "decided");
  await countConferenceWaiting(undefined);
  return { ok: true };
}

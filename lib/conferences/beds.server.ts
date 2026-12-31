import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { site } from "@/lib/content/pauseai-uk/site";
import { send } from "@/lib/email/sending.server";
import { watch } from "@/lib/notifications/watchers.server";
import { refused, type FormResult } from "@/lib/form-result";
import { logChange } from "@/lib/server/audit.server";
import { query } from "@/lib/server/db.server";
import { randomId } from "@/lib/server/random-id.server";
import { currentSite } from "@/lib/site-url.server";
import { hashOf } from "@/lib/supporters/preference-links.server";
import { now } from "@/lib/now";
import { hasNightsForm } from "./conference-code";
import { conferenceEmailsCopy } from "./sent-copy";
import type { KeptAnswer, SignupAnswer } from "./signups";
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
 * A new token for sign-up `signup`'s link to the nights form: random, but
 * the same each time in a fixture build, so the storyboard's links are the
 * same each run.
 */
async function nightsToken(signup: number): Promise<string> {
  return (await randomId(18, () => `nights ${signup}`)).toString("base64url");
}

/**
 * Development only: a link to the nights form for sign-up `signup`, its
 * path, as the email approving its bed carries, made afresh, as only the
 * token's hash is kept; undefined for a sign-up whose bed isn't approved.
 */
export async function newNightsLink(signup: number): Promise<string | undefined> {
  const token = await nightsToken(signup);
  const [made] = await query<{ slug: string }>(
    `UPDATE conference_signups s SET nights_link_hash = $2 FROM conferences c
     WHERE s.id = $1 AND c.id = s.conference_id AND s.bed = 'approved' RETURNING c.slug`,
    [signup, hashOf(token)],
  );
  return made && nightsPath(made.slug, token);
}

/**
 * Approves or declines the bed sign-up `signup` waits for, one of
 * conference `slug`'s, for staff member `by`: keeps the decision, and for
 * an approval a new link to the nights form; emails the person what was
 * decided, with that link; logs it, starts `by` watching the conference,
 * and counts its people waiting again. An email that doesn't go is
 * reported where it's sent, and the decision stands. Refused for a bed
 * that isn't waiting any more, and an approval at a conference with no
 * nights form (hasNightsForm), as its email's link would lead nowhere.
 */
export async function decideBed(
  slug: string,
  signup: number,
  decision: PlaceDecision,
  by: string,
): Promise<FormResult<"gone" | "no-form">> {
  if (decision === "approved" && !hasNightsForm(slug)) return refused("no-form");
  const token = await nightsToken(signup);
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
      From: `${(await currentOrganisation()).name} <${site.contactEmail}>`,
      To: decided.email,
      ...(decision === "approved"
        ? {
            Subject: emails.bedApproved.subject(decided.title),
            TextBody: emails.bedApproved.body({
              name: decided.name,
              conference: decided.title,
              link: (await currentSite()).url(nightsPath(slug, token)).toString(),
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
  await countConferenceWaiting();
  return { ok: true };
}

/**
 * The nights form for a conference that a link opens, as its page needs
 * it: the sign-up, the name they signed up with, the nights the conference
 * offers, as yyyy-mm-dd, in order, and whether they've sent their nights
 * already.
 */
export type NightsLink = { signup: number; name: string; offered: string[]; sent: boolean };

/** The nights form for conference `slug` that `token` opens (NightsLink): undefined for a token no sign-up there has, or one whose bed isn't approved now. */
export async function nightsLinkOf(slug: string, token: string): Promise<NightsLink | undefined> {
  const [link] = await query<NightsLink>(
    `SELECT s.id::int AS signup, f.name,
       (SELECT coalesce(array_agg(night::text ORDER BY night), '{}') FROM unnest(c.nights) AS night) AS offered,
       s.nights IS NOT NULL AS sent
     FROM conference_signups s JOIN conferences c ON c.id = s.conference_id JOIN form_entries f ON f.id = s.entry_id
     WHERE c.slug = $1 AND s.nights_link_hash = $2 AND s.bed = 'approved'`,
    [slug, hashOf(token)],
  );
  return link;
}

/**
 * Keeps what the nights form that `token` opens sent, once its conference's
 * own code has checked it: their `nights`, as yyyy-mm-dd, and `answers`,
 * which join their sign-up's, marked as the accommodation form's and when
 * it was sent. Refused for a link that's no one's (nightsLinkOf), and once
 * they've sent their nights.
 */
export async function keepNights(
  slug: string,
  token: string,
  nights: string[],
  answers: SignupAnswer[],
): Promise<FormResult<"gone" | "sent">> {
  const link = await nightsLinkOf(slug, token);
  if (!link) return refused("gone");
  const at = now().toISOString();
  const kept: KeptAnswer[] = answers.map((answer) => ({ form: "accommodation", at, ...answer }));
  // Not if they've sent them since the link was read, as from two tabs at once.
  const [saved] = await query(
    `UPDATE conference_signups SET nights = $2::date[], answers = answers || $3::jsonb
     WHERE id = $1 AND nights IS NULL RETURNING id`,
    [link.signup, nights, JSON.stringify(kept)],
  );
  return saved ? { ok: true } : refused("sent");
}

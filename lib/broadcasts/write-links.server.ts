import "server-only";
import { onChannel } from "@/lib/providers";
import { filledFormPath } from "@/lib/campaigns/form-fill";
import { campaignPath } from "@/lib/content/pauseai-uk/campaigns";
import { siteCampaign } from "@/lib/campaigns/made-campaigns.server";
import type { MailingRecipientValues } from "@/lib/mailings/doc";
import { displayPostcode } from "@/lib/postcodes";
import { query } from "@/lib/server/db.server";
import type { Site } from "@/lib/site-url.server";
import { hashOf, PAGE_DAYS } from "@/lib/supporters/preference-links.server";
import { HAS_MP, mpLinkCampaign, mpLinksAmong } from "./broadcasts";

// A copy's links to write to the reader's MP in a campaign. Each carries the
// copy's own link token, as its unsubscribe link does, never their name,
// postcode or address, which anyone it's forwarded to could read. The token
// finds the copy, and the copy its supporter, whose name, postcode and first
// line of their address the campaign's form is opened with.

/** The address, on `site`, of a copy's link to write to their MP in campaign `slug`, by the copy's link token. */
function writeLink(site: Site, token: string, slug: string): string {
  return site.url(`/write/${token}/${slug}`).toString();
}

/**
 * A copy's merge values with its links to write to their MP on `site`, one for each
 * of `fields`, its words' (fieldsIn), that's such a link, for someone with
 * an MP; as they are for anyone else, who's never sent a field about their
 * MP (mpFieldSeenWithoutMp).
 */
export function withWriteLinks<Merge extends MailingRecipientValues>(
  site: Site,
  merge: Merge,
  token: string,
  fields: string[],
): Merge {
  if (!merge.meets.includes(HAS_MP)) return merge;
  const links = mpLinksAmong(fields).map((field) => [field, writeLink(site, token, mpLinkCampaign(field)!)]);
  return { ...merge, values: { ...merge.values, ...Object.fromEntries(links) } };
}

/**
 * What a campaign's form is opened with, from a link to write to their MP:
 * their name, the postcode that places them, and the first line of their
 * address, and their email, each if known. The first line is the latest
 * they gave with that postcode, as one given with another is an address
 * they've left. The email is the one an email's copy went to, and for a
 * text's, the one we saw from them most recently.
 */
export type WriteLinkFill = {
  name: string | null;
  postcode: string | null;
  addressFirstLine: string | null;
  email: string | null;
};

/**
 * Where a link to write to their MP in campaign `slug` goes: the campaign's
 * page, with what its form is opened with (WriteLinkFill) for the supporter
 * whose copy has `token`, the postcode written as postcodes are,
 * after its #, which browsers never send on, so they stay out of logs. With
 * nothing after it for a token no copy has, one sent more than PAGE_DAYS
 * ago, or one whose supporter was erased. For a campaign with no page now,
 * in the code or made by staff, the campaigns' own page, which leads to the
 * first.
 */
export async function writeLinkPath(token: string, slug: string): Promise<string> {
  const campaign = await siteCampaign(slug);
  if (!campaign) return "/campaigns";
  const [found] = await query<WriteLinkFill>(
    `SELECT c.merge_values ->> 'name' AS name, CASE WHEN p.basis = 'postcode' THEN p.given END AS postcode,
       (SELECT a.address_first_line FROM supporter_contact a
        WHERE a.supporter_id = c.supporter_id AND a.address_first_line IS NOT NULL AND p.basis = 'postcode'
          AND upper(replace(a.postcode, ' ', '')) = upper(replace(p.given, ' ', ''))
        ORDER BY a.at DESC, a.address_first_line LIMIT 1) AS "addressFirstLine",
       CASE WHEN ${onChannel("m", "email")} THEN c.address ELSE
         (SELECT lower(trim(i.email)) FROM supporter_identity i WHERE i.supporter_id = c.supporter_id
          ORDER BY i.seen_at DESC NULLS LAST, i.email LIMIT 1) END AS email
     FROM broadcast_messages c JOIN mailings m ON m.id = c.mailing_id
       LEFT JOIN supporter_place p ON p.supporter_id = c.supporter_id
     WHERE c.link_token_hash = $1 AND c.supporter_id IS NOT NULL
       AND coalesce(c.sent_at, now()) > now() - make_interval(days => $2)`,
    [hashOf(token), PAGE_DAYS],
  );
  return filledFormPath(campaignPath(campaign), {
    name: found?.name ?? "",
    postcode: found?.postcode ? displayPostcode(found.postcode) : "",
    address: found?.addressFirstLine ?? "",
    email: found?.email ?? "",
  });
}

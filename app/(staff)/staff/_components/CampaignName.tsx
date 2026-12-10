import { campaignNamed } from "@/lib/content/pauseai-uk/campaigns";
import StaffLink from "./ui/StaffLink";

/** A campaign's name, as CampaignName says it, in words alone: for a download. */
export function campaignName(slug: string, title?: string | null): string {
  return campaignNamed(slug)?.title ?? title ?? slug;
}

/**
 * A campaign by its name, leading to its page here, or plain for staff who
 * can't open that page. `title` is the campaigns table's, for one no longer
 * in the site's code, or its slug where there's no `title` to hand, as in an
 * old entry of the audit log.
 */
export default function CampaignName({
  slug,
  title,
  linked = true,
}: {
  slug: string;
  title?: string | null;
  linked?: boolean;
}) {
  const name = campaignName(slug, title);
  return linked ? <StaffLink href={`/staff/supporters/campaigns/${slug}`}>{name}</StaffLink> : <>{name}</>;
}

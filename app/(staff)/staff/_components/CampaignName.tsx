import { staffHref } from "@/lib/staff-links";
import StaffLink from "./ui/StaffLink";

/** A campaign's name, as CampaignName says it, in words alone: for a download. */
export function campaignName(slug: string, title?: string | null): string {
  return title ?? slug;
}

/**
 * A campaign by its name, leading to its page here, or plain for staff who
 * can't open that page. `title` is the campaigns table's, or its slug where
 * there's no `title` to hand, as in an old entry of the audit log.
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
  return linked ? <StaffLink href={staffHref.campaign(slug)}>{name}</StaffLink> : <>{name}</>;
}

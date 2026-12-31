import { staffHref } from "@/lib/staff-links";
import type { Organisation } from "@/lib/organisations";
import { Muted } from "@/components/ui/Text";
import { monthsAndYears } from "@/lib/dated-groups";
import type { CampaignSummary } from "@/lib/campaigns/campaigns.server";
import { staffDateSpan } from "@/lib/staff-time";
import { countsOpening, type Count } from "../ui/Counts";
import { NeedsAndFine } from "../mailings/CopyCounts";
import { stateCounts } from "../letters/CopyStatus";
import DatedRows, { DatedRow, RowGroup, RowTitle, StandingSentence } from "../ui/DatedRows";
import Empty from "../ui/Empty";
import StaffLink from "../ui/StaffLink";
import { asksCopy } from "@/lib/asks/copy";
import { campaignsCopy } from "./copy";

const copy = campaignsCopy.campaigns;

/** How a campaign's letters stand, a count for each state, as a mailing's are told (mailingCounts). */
export function campaignCounts(campaign: CampaignSummary): Count[] {
  return stateCounts(campaign.states, ["sent", "replied", "answered", "look", "spam", "error", "unreached"]);
}

/** How many of a campaign's letters went, whatever came of them. */
const went = ({ states }: CampaignSummary) => states.sent + states.replied + states.answered + states.spam;

/** A campaign's ask, as its row and its page lead into it: "Ask to sign" and its title. */
export function CampaignAsk({ campaign }: { campaign: CampaignSummary }) {
  if (!campaign.ask) return <>{asksCopy.asks.noAsk}</>;
  return (
    <>
      {asksCopy.asks.askTo[campaign.askKind!]}{" "}
      <StaffLink href={staffHref.ask(campaign.ask)}>{campaign.askTitle}</StaffLink>
    </>
  );
}

/**
 * The days a campaign's letters were written, first to last, or one day if
 * they're the same: a year is said only once, and not if it's `year`.
 */
export function letterRange(first: Date, last: Date, year: string, organisation: Organisation): string {
  return staffDateSpan(first, last, organisation, year)!;
}

/** One campaign, a row: when its letters were written, or that it has none; its title, who it's from, how far it reached and its ask; then its counts. */
function Row({
  campaign,
  year,
  organisation,
}: {
  campaign: CampaignSummary;
  year: string;
  organisation: Organisation;
}) {
  const href = staffHref.campaign(campaign.slug);
  return (
    <DatedRow
      when={
        campaign.firstAt && campaign.lastAt
          ? letterRange(campaign.firstAt, campaign.lastAt, year, organisation)
          : copy.noLetters
      }
      // How many went, after a dot, as a mailing's row says where it stands; then what needs a look. One with no
      // letters says so at its left, so nothing here.
      standing={
        <>
          {campaign.letters > 0 && <StandingSentence tone="grey">{copy.sent(went(campaign))}</StandingSentence>}
          <NeedsAndFine counts={countsOpening(href, campaignCounts(campaign))} />
        </>
      }
    >
      <RowTitle href={href}>{campaign.title}</RowTitle>
      <Muted>
        {copy.fromSupporters}
        {campaign.letters > 0 && ` · ${copy.lettersTo(campaign.letters, campaign.politicians)}`}
        {" · "}
        <CampaignAsk campaign={campaign} />
      </Muted>
    </DatedRow>
  );
}

/**
 * The list of campaigns, built as the mailings list is: first those with no
 * letters yet, then month and year sections, each campaign under the month of
 * its most recent letter, a row with the same counts box.
 */
export default function CampaignsOverview({
  campaigns,
  now,
  organisation,
}: {
  campaigns: CampaignSummary[];
  now: string;
  organisation: Organisation;
}) {
  if (campaigns.length === 0) return <Empty>{copy.none}</Empty>;
  const at = new Date(now);
  const year = now.slice(0, 4);
  const when = (campaign: CampaignSummary) => campaign.lastAt!.toISOString();
  const none = campaigns.filter((campaign) => !campaign.lastAt);
  const written = campaigns.filter((campaign) => campaign.lastAt);
  return (
    <DatedRows>
      {none.length > 0 && (
        <RowGroup>
          {none.map((campaign) => (
            <Row organisation={organisation} key={campaign.slug} campaign={campaign} year={year} />
          ))}
        </RowGroup>
      )}
      {monthsAndYears(written, when, at, organisation).map((group) => (
        <RowGroup key={group.key} id={`campaigns-${group.key}`} heading={group.heading}>
          {group.items.map((campaign) => (
            <Row organisation={organisation} key={campaign.slug} campaign={campaign} year={year} />
          ))}
        </RowGroup>
      ))}
    </DatedRows>
  );
}

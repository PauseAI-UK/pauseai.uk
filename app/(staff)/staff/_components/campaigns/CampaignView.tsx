import type { Organisation } from "@/lib/organisations";
import { cornerActionClass } from "../ui/CornerActions";
import Watching, { type Watch } from "../email/Watching";
import { ButtonLink } from "@/components/ui/Button";
import { Muted } from "@/components/ui/Text";
import { askHref } from "@/lib/asks/asks";
import { kindHas } from "@/lib/campaign-kinds";
import { campaignPath } from "@/lib/content/pauseai-uk/campaigns";
import type { CampaignSummary, CampaignVersion } from "@/lib/campaigns/campaigns.server";
import type { LetterSummary } from "@/lib/letters/records.server";
import { LETTER_TABS, type LettersSearch } from "@/lib/letters/list-search";
import { among, filtersPath, pageParam } from "@/lib/list-params";
import { staffDate } from "@/lib/staff-time";
import SecondSendCard from "./SecondSendCard";
import type { SecondSend } from "@/lib/campaigns/second-send.server";
import CampaignLetter from "./CampaignLetter";
import { DeleteDraft } from "../mailings/MailingButtons";
import type { UnpublishedDraft } from "@/lib/campaigns/campaign-letters.server";
import type { FormResult } from "@/lib/form-result";
import { CampaignAsk, campaignCounts } from "./CampaignsOverview";
import Band, { BandFact } from "../ui/Band";
import { CountGroups } from "../mailings/CopyCounts";
import { wentAndGone } from "../letters/CopyStatus";
import Grid, { Card, Column } from "../ui/Grid";
import ListFrame, { type ListColumn } from "../ui/ListFrame";
import Progress from "../ui/Progress";
import StaffLink from "../ui/StaffLink";
import AnswerWord from "../asks/AnswerWord";
import LetterStatus from "../letters/LetterStatus";
import styles from "../mailings/MailingView.module.css";
import TestTag from "../ui/TestTag";
import ExternalLink from "../ui/ExternalLink";
import When from "../ui/When";
import { asksCopy } from "@/lib/asks/copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { mailingsCopy } from "../mailings/copy";
import { campaignsCopy } from "./copy";
import { lettersCopy } from "../letters/copy";

const copy = campaignsCopy.campaigns;
const words = lettersCopy.letters;

/** A campaign's letters' columns: the politician, with their seat, party and answer; who wrote it and when; how much was their own; how it went, leading to it. */
const campaignLetterColumns = (organisation: Organisation): ListColumn<LetterSummary>[] => [
  {
    key: "politician",
    label: copy.columns.politician,
    cell: (l) => (
      <span className={styles.who}>
        <span>
          <StaffLink href={`/staff/politicians/people/${l.politicianId}`}>{l.mpName}</StaffLink>
          <TestTag isTest={l.isTest} />
        </span>
        <Muted>{[l.constituency, l.party].filter(Boolean).join(" · ")}</Muted>
        {l.answer && (
          <span className={styles.answer}>
            <AnswerWord status={l.answer} />
          </span>
        )}
      </span>
    ),
  },
  {
    key: "from",
    label: copy.columns.from,
    cell: (l) => (
      <span className={styles.who}>
        {l.supporterId === null ? (
          l.senderName
        ) : (
          <StaffLink href={`/staff/supporters/people/${l.supporterId}`}>{l.senderName}</StaffLink>
        )}
        <Muted>
          <When organisation={organisation} at={l.createdAt} day />
        </Muted>
      </span>
    ),
  },
  {
    key: "ownWords",
    label: copy.columns.ownWords,
    short: true,
    cell: (l) => (l.ownWords === null ? <Muted>–</Muted> : words.ownWords(l.ownWords)),
  },
  {
    key: "status",
    label: copy.columns.status,
    short: true,
    cell: (l) => (
      <span className={styles.who}>
        <LetterStatus
          status={l.status}
          answered={Boolean(l.answer)}
          replied={Boolean(l.repliedAt)}
          toCheck={l.toCheck}
          autoReplied={Boolean(l.autoRepliedAt)}
          sentBy={l.backend === "airtable" ? null : l.backend}
        />
        <StaffLink href={`/staff/supporters/campaigns/letters/${l.id}`}>{staffVocabulary.theLetter}</StaffLink>
      </span>
    ),
  },
];

/** What a campaign's page shows. */
export type CampaignPageProps = {
  campaign: CampaignSummary;
  versions: CampaignVersion[];
  changed: number;
  /** Who a part of a letter is for, by its condition (answerLabels()), for a letter with parts. */
  conditions?: Record<string, string>;
  /**
   * For a campaign whose letter staff write, in the code or made by them: its draft with
   * changes that aren't published, or null for none; and the Server Action
   * that deletes it.
   */
  draft?: UnpublishedDraft | null;
  discard?: (form: FormData) => Promise<FormResult<never>>;
  letters: { letters: LetterSummary[]; total: number; pages: number; pageSize: number };
  search: LettersSearch;
  /** Who's watching, at its top right, then Edit, one group of buttons (Watching). */
  watch?: Watch;
  organisation: Organisation;
  /** Its second send, for a campaign whose letter staff write (lib/campaigns/second-send.server.ts). */
  secondSend?: SecondSend;
};

/**
 * Where the public reads a campaign: its page on the site, for a kind with
 * one, or where its letter is kept; nothing if neither.
 */
function PublicPage({ campaign }: { campaign: CampaignSummary }) {
  if (kindHas(campaign.kind, "sitePage"))
    return <StaffLink href={campaignPath(campaign)}>{copy.seePublicPage}</StaffLink>;
  if (!campaign.url) return <Muted>–</Muted>;
  return <ExternalLink href={campaign.url}>{copy.seePublicPage}</ExternalLink>;
}

/**
 * A campaign's page, in a mailing's shape: its band of who it's from and to,
 * what it asks and when, with its counts; how many answered its ask; then "The letter" beside
 * "Letters", as "The email" is beside "Recipients".
 */
export default function CampaignView({
  campaign,
  versions,
  changed,
  conditions,
  draft,
  discard,
  letters,
  search,
  watch,
  organisation,
  secondSend,
}: CampaignPageProps) {
  const path = `/staff/supporters/campaigns/${campaign.slug}`;
  const { page, ...filters } = search;
  void page;
  // The tab the URL chooses, if it's one there is.
  const [tab] = among([search.tab], LETTER_TABS);
  // Each count shows those it counts, keeping the list's other filters; pressed again, it shows them all, as Show all the letters does.
  const counts = campaignCounts(campaign).map((count) => {
    const current = count.key === search.tab;
    return {
      ...count,
      href: filtersPath(path, { ...filters, tab: current ? "" : count.key }),
      current,
    };
  });
  return (
    <div className={styles.page}>
      <Band
        title={campaign.title}
        // One of a kind staff can edit is edited as an ask is; the rest are fixed.
        corner={
          (watch || kindHas(campaign.kind, "editable")) && (
            <Watching watch={watch}>
              {kindHas(campaign.kind, "editable") && (
                <StaffLink className={cornerActionClass} href={`${path}/edit`}>
                  {asksCopy.asks.edit}
                </StaffLink>
              )}
            </Watching>
          )
        }
        aside={<CountGroups groups={wentAndGone(counts)} />}
      >
        <BandFact label={copy.from}>{copy.supporters(campaign.supporters)}</BandFact>
        <BandFact label={copy.to}>{staffVocabulary.politicians(campaign.politicians)}</BandFact>
        <BandFact label={campaign.ask ? asksCopy.asks.askTo[campaign.askKind!] : mailingsCopy.mailings.fields.ask}>
          {campaign.ask ? (
            <StaffLink href={askHref(campaign.ask)}>{campaign.askTitle}</StaffLink>
          ) : (
            <CampaignAsk campaign={campaign} />
          )}
        </BandFact>
        <BandFact label={copy.started}>{campaign.firstAt && staffDate(campaign.firstAt, organisation)}</BandFact>
        <BandFact label={copy.last}>{campaign.lastAt && staffDate(campaign.lastAt, organisation)}</BandFact>
        <BandFact label={copy.publicPage}>
          <PublicPage campaign={campaign} />
        </BandFact>
      </Band>
      {campaign.ask && (
        <Grid>
          <Card span={6} as="div">
            <Progress
              value={campaign.answered}
              max={campaign.politicians}
              tone="green"
              label={lettersCopy.copyStates.tabs.answered}
              big
            >
              {mailingsCopy.mailingPages.answeredBar(campaign.answered, campaign.politicians)}
            </Progress>
          </Card>
        </Grid>
      )}
      <Grid>
        <Column span={3}>
          <Card
            look="aside"
            title={copy.theLetter}
            id="campaign-letter"
            action={
              draft === undefined ? undefined : draft ? (
                <div className={styles.letterActions}>
                  <ButtonLink variant="ghost" size="small" href={`${path}/letter`}>
                    {copy.carryOn}
                  </ButtonLink>
                  <DeleteDraft id={draft.id} action={discard!} says={{}} />
                </div>
              ) : (
                <ButtonLink variant="ghost" size="small" href={`${path}/letter`}>
                  {copy.editLetter}
                </ButtonLink>
              )
            }
          >
            <CampaignLetter
              versions={versions}
              conditions={conditions}
              unpublished={draft ?? undefined}
              staffWrite={draft !== undefined}
            />
          </Card>
          {secondSend && <SecondSendCard secondSend={secondSend} path={path} organisation={organisation} />}
        </Column>
        <Card span={3} as="div">
          <div className={styles.recipientsHead}>
            <h2>
              {!tab ? copy.lettersTitle : tab === "changed" ? copy.tabs.changed : lettersCopy.copyStates.tabs[tab]}
            </h2>
            {search.tab ? (
              <StaffLink href={filtersPath(path, { ...filters, tab: "" })}>{copy.showAll}</StaffLink>
            ) : (
              changed > 0 && (
                <StaffLink href={filtersPath(path, { ...filters, tab: "changed" })}>
                  {copy.changedLink(changed)}
                </StaffLink>
              )
            )}
          </div>
          <ListFrame
            count={lettersCopy.letters.total(letters.total)}
            total={letters.total}
            page={Number(search.page) || 1}
            pages={letters.pages}
            pageSize={letters.pageSize}
            href={(n) => filtersPath(path, { ...filters, page: "" }, pageParam(n))}
            columns={campaignLetterColumns(organisation)}
            rows={letters.letters}
            rowKey={(l) => l.id}
            empty={words.none}
          />
        </Card>
      </Grid>
    </div>
  );
}

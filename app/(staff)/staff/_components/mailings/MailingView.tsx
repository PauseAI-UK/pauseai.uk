import type { Organisation } from "@/lib/organisations";
import { PROVIDERS } from "@/lib/providers";
import StaffLink from "../ui/StaffLink";
import Watching, { type Watch } from "../notifications/Watching";
import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";
import Tag, { type TagTone } from "@/components/ui/Tag";
import { Muted } from "@/components/ui/Text";
import { askHref } from "@/lib/asks/asks";
import { checkMailingDoc } from "@/lib/mailings/doc";
import { answerLabels, MAILING_FIELDS } from "@/lib/mailings/fields";
import { politicianLabels } from "@/lib/politicians/letter-fields";
import type { Ask } from "@/lib/asks/records.server";
import type { MailingState, WrittenMailing } from "@/lib/mailings/drafts.server";
import type { Mailing, MailingRecipient } from "@/lib/mailings/records.server";
import { filtersPath, pageParam } from "@/lib/list-params";
import { dueIn, staffWhen, staffDate, staffDateSpan, staffTime } from "@/lib/staff-time";
import { now } from "@/lib/now";
import type { FormResult } from "@/lib/form-result";
import { ChangeTimeForm } from "./DueTime";
import { CopyMailing, StopMailing, type Sends } from "./MailingButtons";
import MailEmail from "./MailEmail";
import MailingFiles from "./MailingFiles";
import { MailingLetter } from "./MailingLetter";
import { mailingCounts } from "./MailingsOverview";
import Band, { BandFact } from "../ui/Band";
import { countsFiltering } from "../ui/Counts";
import { CountGroups } from "./CopyCounts";
import { wentAndGone } from "../letters/CopyStatus";
import Grid, { Card } from "../ui/Grid";
import Progress from "../ui/Progress";
import Strip from "../ui/Strip";
import ListFrame, { type ListColumn } from "../ui/ListFrame";
import Bubble from "@/components/ui/Bubble";
import AnswerWord from "../asks/AnswerWord";
import LetterStatus from "../letters/LetterStatus";
import styles from "./MailingView.module.css";
import TestTag from "../ui/TestTag";
import { asksCopy } from "@/lib/asks/copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { mailingsCopy } from "./copy";
import { lettersCopy } from "../letters/copy";
import { StaffSentence } from "../ui/StaffMember";

const copy = mailingsCopy.mailingPages;

/** A mailing's Server Action that a form sends, refused for a mailing that's gone or has moved on. */
type MailingAction = (form: FormData) => Promise<FormResult<"gone">>;

/** Change the time's, refused for a time that has passed too. */
type RescheduleAction = (form: FormData) => Promise<FormResult<"too-soon" | "gone">>;

/** The Server Actions of a mailing's page once it's scheduled, which the page hands in: Unschedule and Stop sending's, Change the time's, and Copy mailing's. */
export type MailingViewActions = { stop: MailingAction; reschedule: RescheduleAction; copy?: MailingAction };

/** A mailing's state, as its tag says it: blue while it's going out, grey once it has or never will. */
const STATE_TONES: Record<MailingState, TagTone | undefined> = {
  draft: undefined,
  scheduled: "blue",
  sending: "blue",
  sent: undefined,
  // Amber, as we stopped it, as its stopped letters are (docs/staff-pages.md, "Status colours").
  cancelled: "amber",
};

/** Each merge field's label, and each answer to an ask's, as a part only for them says it. */
function letterLabels(asks: Ask[]): { fields: Record<string, string>; conditions: Record<string, string> } {
  return {
    fields: politicianLabels(MAILING_FIELDS),
    conditions: answerLabels(asks),
  };
}

/**
 * A recipient's columns: who, with their seat and party, how it was
 * written for one from Airtable, and their answer to the ask; then how it
 * went, when, and the way to their letter's page, with its reply.
 */
function recipientColumns(mailing: Mailing, organisation: Organisation): ListColumn<MailingRecipient>[] {
  return [
    {
      key: "name",
      label: mailingsCopy.mailings.recipientColumns.name,
      cell: (r) => (
        <span className={styles.who}>
          <span>
            <StaffLink href={`/staff/politicians/people/${r.politicianId}`}>{r.name}</StaffLink>
            <TestTag isTest={r.isTest} />
          </span>
          <Muted>
            {[r.constituency, r.party, mailing.imported && r.personalised && lettersCopy.letters.personalised]
              .filter(Boolean)
              .join(" · ")}
          </Muted>
          {mailing.ask && r.answer && (
            <span className={styles.answer}>
              <AnswerWord status={r.answer} />
            </span>
          )}
        </span>
      ),
    },
    {
      key: "status",
      label: mailingsCopy.mailings.recipientColumns.status,
      short: true,
      cell: (r) => (
        <span className={styles.who}>
          <LetterStatus
            status={r.status}
            skipReason={r.skipReason}
            answered={Boolean(mailing.ask && r.answer)}
            replied={Boolean(r.repliedAt)}
            toCheck={r.toCheck}
            autoReplied={r.autoReplied}
            sentBy={mailing.imported ? null : "gmail"}
          />
          <Muted>{staffDate(r.repliedAt ?? r.sentAt ?? mailing.updatedAt, organisation)}</Muted>
          {!r.skipReason && (
            <StaffLink href={`/staff/politicians/mailings/${mailing.id}/letters/${r.letterId}`}>
              {r.repliedAt ? staffVocabulary.letterAndReplies(Math.max(r.replies, 1)) : staffVocabulary.theLetter}
            </StaffLink>
          )}
        </span>
      ),
    },
  ];
}

/** Change the time: a button with a small form of the day and hour, in London, in a bubble under it. */
function ChangeTime({ mailing, action }: { mailing: WrittenMailing; action: RescheduleAction }) {
  return (
    <Bubble id="change-time" trigger={buttonClass({ variant: "ghost", fit: true })} label={copy.changeTime}>
      <ChangeTimeForm id={mailing.id} dueAt={mailing.dueAt!} action={action} className={styles.changeTime} />
    </Bubble>
  );
}

/**
 * Where a mailing stands, under its band, each in the same white card:
 * how long till one scheduled sends, large and blue, as it's going out,
 * over what goes (when is in the band above), with what changes its time
 * (`changeTimes`) and Unschedule; how far one sending has got, with Stop
 * sending; once sent, how many of everyone it went to have answered its ask.
 * Nothing for one with no ask. `due` replaces how long till one scheduled
 * sends, as for a broadcast past its time that waits. `paused` replaces the
 * words over the bar of one sending with nothing going out for now, and its
 * bar is grey; `stopLabel` replaces Stop sending, as for a broadcast with
 * nothing left to send but emails it's waiting to hear arrived.
 * `changeTimes` stands beside Stop sending too, when it's given for one
 * sending, as for a broadcast, which has a time to stop trying as well.
 * `soFar` replaces the bar of one sending with words, large, for one with
 * no end to measure how far it's got against, such as a rolling broadcast.
 * `stop` is Unschedule's and Stop sending's action, with its feature's words
 * for why it's refused (Sends).
 */
export function MailingStanding<Reason extends string = never>({
  mailing,
  written,
  stop,
  line,
  due,
  paused,
  stopLabel = copy.stopSending,
  changeTimes,
  soFar,
}: {
  mailing: Pick<Mailing, "ask" | "to" | "sent" | "failed" | "answered">;
  written?: WrittenMailing;
  stop: Sends<Reason>;
  line?: string;
  due?: string;
  paused?: string;
  stopLabel?: string;
  changeTimes?: ReactNode;
  soFar?: string;
}) {
  if (written?.state === "scheduled") {
    return (
      <Grid>
        <Card span={6} as="div">
          <div className={styles.standing}>
            <div className={styles.due}>
              <strong>{due ?? copy.sendsIn(dueIn(written.dueAt!, now()))}</strong>
              <span>{line ?? copy.scheduledLine(mailing.to, written.fromName || written.sentFrom!)}</span>
            </div>
            <div className={styles.actions}>
              {changeTimes}
              <StopMailing id={written.id} label={copy.unschedule} {...stop} full />
            </div>
          </div>
        </Card>
      </Grid>
    );
  }
  if (written?.state === "sending") {
    return (
      <Grid>
        <Card span={6} as="div">
          <div className={styles.standing}>
            {soFar ? (
              <div className={styles.due}>
                <strong>{soFar}</strong>
              </div>
            ) : (
              <div className={styles.bar}>
                <Progress
                  value={mailing.sent + mailing.failed}
                  max={mailing.to}
                  tone={paused ? "grey" : "blue"}
                  label={copy.sentLabel}
                  big
                >
                  {paused ?? copy.sendingBar(mailing.sent + mailing.failed, mailing.to)}
                </Progress>
              </div>
            )}
            <div className={styles.actions}>
              {changeTimes}
              <StopMailing id={written.id} label={stopLabel} {...stop} full />
            </div>
          </div>
        </Card>
      </Grid>
    );
  }
  if (!mailing.ask) return null;
  // Out of everyone it went to: someone whose letter bounced may have answered some other way.
  return (
    <Grid>
      <Card span={6} as="div">
        <Progress
          value={mailing.answered}
          max={mailing.to}
          tone="green"
          label={lettersCopy.copyStates.tabs.answered}
          big
        >
          {copy.answeredBar(mailing.answered, mailing.to)}
        </Progress>
      </Card>
    </Grid>
  );
}

/** The quiet line under who a mailing or broadcast is from: their name, if it has one, then what sends it. */
export function fromDetail(name: string | null | undefined, sentBy: string): string {
  return [name, mailingsCopy.mailingPages.sendFacts.viaDetail(sentBy)].filter(Boolean).join(" · ");
}

/** When it went, or goes, and who sent it, as the band's first fact says it. */
export function MailingWhen({
  mailing,
  written,
  organisation,
}: {
  mailing: Pick<Mailing, "sentAt" | "endedAt">;
  written?: Pick<WrittenMailing, "createdBy" | "state" | "dueAt">;
  organisation: Organisation;
}) {
  const by = written?.createdBy && <StaffSentence words={copy.by} email={written.createdBy} />;
  if (written?.state === "scheduled") {
    return (
      <BandFact label={copy.states.scheduled} detail={by}>
        {staffWhen(written.dueAt!, organisation, "short")}
      </BandFact>
    );
  }
  if (written?.state === "sending") {
    return (
      <BandFact label={copy.started} detail={by}>
        {staffTime(written.dueAt!, organisation)}
      </BandFact>
    );
  }
  return (
    <BandFact label={mailingsCopy.mailings.fields.sentAt} detail={by}>
      {/* One that went out over days, from its first to its last. */}
      {mailing.endedAt
        ? staffDateSpan(mailing.sentAt, mailing.endedAt, organisation)
        : mailing.sentAt
          ? staffDate(mailing.sentAt, organisation)
          : mailingsCopy.mailings.notSent}
    </BandFact>
  );
}

/**
 * The text of a mailing from before the site could send: the template the
 * import rebuilt, with its fields as chips, and said so if it's only
 * approximate; or that there's none.
 */
function ImportedText({ mailing }: { mailing: Mailing }) {
  const doc = checkMailingDoc(mailing.importedText);
  if (!doc) return <p>{mailingsCopy.mailings.noText}</p>;
  return (
    <MailEmail
      from={mailing.sentFrom ?? mailing.fromName ?? mailingsCopy.mailings.notRecorded}
      subject={mailing.importedSubject}
    >
      {mailing.importedTextApproximate && <Strip tone="amber">{lettersCopy.letterThread.approximate}</Strip>}
      <MailingLetter doc={doc} fields={mailingsCopy.mailings.importedFields} conditions={{}} />
    </MailEmail>
  );
}

/**
 * A mailing's page, once scheduled: a band of its title, who from, who it was
 * for, its ask, and when it went and who sent it, with its counts, each
 * leading to those recipients; where it stands (MailingStanding); then the email,
 * white on an aside, as a mail app shows it, beside its recipients, of all of them or those a count chose. One
 * imported from Airtable, with no `written`, has only what Airtable kept:
 * who got it and how it was written, but no text or filter.
 */
export default function MailingView({
  mailing,
  written,
  who,
  asks,
  stop,
  reschedule,
  copyIt,
  watch,
  organisation,
}: {
  mailing: Mailing;
  written?: WrittenMailing;
  /** Who it was for, as pills (FilterPills). */
  who?: ReactNode;
  asks: Ask[];
  stop: MailingAction;
  reschedule: RescheduleAction;
  /** Copy mailing, in the ⋯ menu at its top right: one written here only. */
  copyIt?: MailingAction;
  /** Who's watching, at its top right, then Copy, one line of words (Watching). */
  watch?: Watch;
  organisation: Organisation;
}) {
  const path = `/staff/politicians/mailings/${mailing.id}`;
  const groups = wentAndGone(countsFiltering(path, mailingCounts(mailing), mailing.tab));
  const state = written?.state;
  // A mailing with a bar under its band says how it stands there, not in a tag.
  const barred = state === "sending" || (state !== "scheduled" && mailing.ask);
  return (
    <div className={styles.page}>
      <Band
        title={mailing.title}
        tag={
          barred ? undefined : written ? (
            <Tag tone={STATE_TONES[written.state]}>{copy.states[written.state]}</Tag>
          ) : (
            <Tag>{mailingsCopy.mailings.imported}</Tag>
          )
        }
        corner={
          (watch || (written && copyIt)) && (
            <Watching watch={watch}>
              {written && copyIt && (
                <CopyMailing
                  id={written.id}
                  label={copy.copyMailing}
                  action={copyIt}
                  says={mailingsCopy.refusals.copy}
                  atTop={["gone"]}
                />
              )}
            </Watching>
          )
        }
        aside={state !== "scheduled" && <CountGroups groups={groups} />}
      >
        {/* One written here went by its account's Gmail, said under who it's from; an imported one's way isn't known. */}
        <BandFact label={copy.from} detail={written && fromDetail(written.fromName, PROVIDERS.gmail.words.name)}>
          {written
            ? written.sentFrom
            : (mailing.sentFrom ??
              mailing.fromName ??
              (mailing.oldLetters ? mailingsCopy.mailings.notRecorded : mailingsCopy.mailings.imported))}
        </BandFact>
        <BandFact label={copy.to} tall detail={who && staffVocabulary.politicians(mailing.to)}>
          {who ?? staffVocabulary.politicians(mailing.to)}
        </BandFact>
        <BandFact label={mailing.askKind ? asksCopy.asks.askTo[mailing.askKind] : mailingsCopy.mailings.fields.ask}>
          {mailing.ask && <StaffLink href={askHref(mailing.ask)}>{mailing.askTitle}</StaffLink>}
        </BandFact>
        <MailingWhen organisation={organisation} mailing={mailing} written={written} />
      </Band>
      <MailingStanding
        mailing={mailing}
        written={written}
        stop={{ action: stop, says: mailingsCopy.refusals.stop, atTop: ["gone"] }}
        changeTimes={state === "scheduled" && <ChangeTime mailing={written!} action={reschedule} />}
      />
      <Grid>
        {written ? (
          <Card span={3} look="aside" title={copy.emailTitle} id="email-title">
            <MailEmail
              from={written.fromName ? `${written.fromName} <${written.sentFrom}>` : written.sentFrom}
              to={<Muted>{copy.toEach}</Muted>}
              subject={written.subject}
            >
              <MailingLetter doc={written.body} {...letterLabels(asks)} />
              {written.attachments.length > 0 && (
                <MailingFiles files={written.attachments} base={`/staff/politicians/mailings/${written.id}/files`} />
              )}
            </MailEmail>
          </Card>
        ) : (
          <Card span={3} look="aside" title={copy.emailTitle} id="email-title">
            <ImportedText mailing={mailing} />
          </Card>
        )}
        <Card span={3} as="div">
          <div className={styles.recipientsHead}>
            <h2>
              {mailing.tab === "all" ? mailingsCopy.mailings.recipientsTitle : lettersCopy.copyStates.tabs[mailing.tab]}
            </h2>
            {mailing.tab !== "all" && <StaffLink href={path}>{copy.showEveryone}</StaffLink>}
          </div>
          <ListFrame
            count={mailingsCopy.mailings.recipientsCount(mailing.recipientsTotal)}
            total={mailing.recipientsTotal}
            page={mailing.page}
            pages={mailing.pages}
            pageSize={mailing.pageSize}
            href={(n) => filtersPath(path, { tab: mailing.tab === "all" ? "" : mailing.tab, ...pageParam(n) })}
            columns={recipientColumns(mailing, organisation)}
            rows={mailing.recipients}
            rowKey={(r) => r.letterId}
            empty={mailingsCopy.mailings.noRecipients}
          />
        </Card>
      </Grid>
    </div>
  );
}

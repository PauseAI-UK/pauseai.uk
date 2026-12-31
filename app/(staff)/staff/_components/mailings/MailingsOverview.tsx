import { staffHref } from "@/lib/staff-links";
import type { Organisation } from "@/lib/organisations";
import StaffLink from "../ui/StaffLink";
import When from "../ui/When";
import { Muted } from "@/components/ui/Text";
import type { ReactNode } from "react";
import type { MailingGroup } from "@/lib/mailings/groups";
import { mailingWhen } from "@/lib/mailings/groups";
import type { MailingBase, MailingSummary } from "@/lib/mailings/records.server";
import { named } from "@/lib/email-parsing/addresses";
import { dueIn, staffWhenShort, staffDate, staffDateSpan } from "@/lib/staff-time";
import { countsOpening, type Count } from "../ui/Counts";
import { EveryCount, NeedsAndFine } from "./CopyCounts";
import { stateCounts } from "../letters/CopyStatus";
import DatedRows, { DatedRow, RowGroup, RowTitle, StandingSentence, type SentenceTone } from "../ui/DatedRows";
import Empty from "../ui/Empty";
import Progress from "../ui/Progress";
import styles from "./MailingsOverview.module.css";
import { asksCopy } from "@/lib/asks/copy";
import { mailingsCopy } from "./copy";
import { StaffSentence } from "../ui/StaffMember";

const copy = mailingsCopy.mailingPages;

/**
 * How a mailing's letters stand, a count for each state (LETTER_STATES), in
 * the order it happens: what went, what came back, what waits for staff,
 * and what was marked as spam; then what didn't go, the expected first. The same in the list and on
 * its page; a count of none isn't shown.
 */
export function mailingCounts(mailing: MailingSummary): Count[] {
  return stateCounts(mailing.states, ["sent", "replied", "answered", "look", "spam", "not-sent", "error", "unreached"]);
}

/**
 * How a list's rows differ for what it lists: where a row leads, how one
 * sent went, what comes before who it's from, who it's from when not as an
 * email's sender is, and what one scheduled says.
 */
export type OverviewLook<T extends MailingBase> = {
  base: string;
  counts: (mailing: T) => Count[];
  untitled: string;
  none: string;
  /** A picture before the title: a broadcast's channel, telling emails and texts apart at a glance. */
  mark?: (mailing: T) => ReactNode;
  /** What follows the title on its line, for one that has something to say there: a small mark. */
  after?: (mailing: T) => ReactNode;
  lead?: (mailing: T) => ReactNode;
  from?: (mailing: T) => string | undefined;
  /** Where one stands, as a sentence after a dot in its colour, where it has more to say than a mailing does. */
  sentence?: (mailing: T) => Sentence | undefined;
  /**
   * For one with nothing going out for now, though it's sending or past its
   * time: the word for that, over what it waits for or till when, in place of
   * how long till it goes, or that it's sending now, over when. Its bar is
   * grey, as nothing is going.
   */
  paused?: (mailing: T) => { word: string; till: string } | undefined;
  /**
   * For one scheduled or sending that goes its own way, such as a rolling
   * broadcast: the word for it, in blue, over till when, in place of how long
   * till it goes, or that it's sending now. A pause says so first.
   */
  going?: (mailing: T) => { word: string; till: string } | undefined;
  /** Whether one sending has no bar, as there's no end to measure it against, its sentence after its dot alone. */
  barless?: (mailing: T) => boolean;
  /** Every count shows, none folded behind how many are fine: a mailing's replies and answers are what staff look for. */
  unfolded?: boolean;
  /** The keys of counts that aren't fine for this one, though they're grey, so aren't folded with those that are. */
  notFine?: (mailing: T) => string[];
};

/** Where one stands in a list, as a sentence after a dot in its colour (StandingSentence). */
export type Sentence = { tone: SentenceTone; text: string };

/** Where a mailing or a broadcast stands: a draft, scheduled, sending, stopped and how far it got, or sent, and to how many. */
function mailingSentence(mailing: MailingBase): Sentence {
  const words = copy.standing;
  if (mailing.state === "draft") return { tone: "grey", text: words.draft(mailing.to) };
  if (mailing.state === "scheduled") return { tone: "blue", text: words.scheduled(mailing.to) };
  if (mailing.state === "sending")
    return { tone: "blue", text: copy.sendingBar(mailing.sent + mailing.failed, mailing.to) };
  if (mailing.state === "cancelled") return { tone: "grey", text: words.stopped(mailing.sent, mailing.to) };
  return { tone: "grey", text: words.sent(mailing.to) };
}

/** How a list of mailings to politicians looks. */
const MAILINGS_LOOK: OverviewLook<MailingSummary> = {
  base: staffHref.mailings,
  counts: mailingCounts,
  untitled: copy.untitled,
  none: mailingsCopy.mailings.none,
  unfolded: true,
};

/**
 * When, at a row's left: when a draft was last saved; how long till one
 * scheduled goes, or that one is sending now, in blue, as it's going out,
 * over when, or the look's own words for how it goes (`going`); for one
 * `paused`, that, in amber, as it's waiting, over what for; the day one
 * went, with its year when that's not `year`.
 */
function MailingWhen({
  mailing,
  year,
  now,
  paused,
  going,
  organisation,
}: {
  mailing: MailingBase;
  year: string;
  now: Date;
  paused?: { word: string; till: string };
  going?: { word: string; till: string };
  organisation: Organisation;
}) {
  if (mailing.state === "draft") return <Muted>{copy.savedAt(staffDate(mailing.updatedAt, organisation))}</Muted>;
  if (paused) {
    return (
      <span className={styles.dueIn}>
        <strong className={styles.paused}>{paused.word}</strong>
        <span>{paused.till}</span>
      </span>
    );
  }
  if (going && (mailing.state === "scheduled" || mailing.state === "sending")) {
    return (
      <span className={styles.dueIn}>
        <strong className={styles.due}>{going.word}</strong>
        <span>{going.till}</span>
      </span>
    );
  }
  if (mailing.state === "scheduled" || mailing.state === "sending") {
    return (
      <span className={styles.dueIn}>
        <strong className={styles.due}>
          {mailing.state === "sending" ? copy.sendingNow : dueIn(mailing.dueAt!, now)}
        </strong>
        <span>{staffWhenShort(mailing.dueAt!, organisation)}</span>
      </span>
    );
  }
  // One that went out over days, from its first to its last.
  return (
    <>
      {mailing.endedAt ? (
        staffDateSpan(mailing.sentAt ?? mailing.dueAt, mailing.endedAt, organisation, year)!
      ) : (
        <When at={mailingWhen(mailing)} show="day" unsaidYear={year} />
      )}
    </>
  );
}

/**
 * How it stands, at a row's right: its sentence after its dot; while
 * sending, the sentence over the bar of how far it's got, no dot, as the bar
 * says it, the bar leading to it, grey while it's `paused`; and once any
 * went, its counts: every one, where the look says so, or what needs a
 * look, the rest folded behind how many are fine.
 */
function Standing<T extends MailingBase>({
  mailing,
  href,
  look,
  paused,
}: {
  mailing: T;
  href: string;
  look: OverviewLook<T>;
  paused: boolean;
}) {
  const { tone, text } = look.sentence?.(mailing) ?? mailingSentence(mailing);
  return (
    <>
      {mailing.state === "sending" && !look.barless?.(mailing) ? (
        <StaffLink href={href} className={styles.bar}>
          <Progress
            value={mailing.sent + mailing.failed}
            max={mailing.to}
            tone={paused ? "grey" : "blue"}
            label={copy.sentLabel}
          >
            <StandingSentence>{text}</StandingSentence>
          </Progress>
        </StaffLink>
      ) : (
        <StandingSentence tone={tone}>{text}</StandingSentence>
      )}
      {mailing.state !== "draft" &&
        mailing.state !== "scheduled" &&
        (look.unfolded ? (
          <EveryCount counts={countsOpening(href, look.counts(mailing))} />
        ) : (
          <NeedsAndFine counts={countsOpening(href, look.counts(mailing))} also={look.notFine?.(mailing)} />
        ))}
    </>
  );
}

/**
 * One mailing, a row: when; its title, leading to it, over who it's from,
 * name and address, the staff member who wrote it, and its ask; how it stands.
 */
function Row<T extends MailingBase>({
  mailing,
  year,
  now,
  look,
  organisation,
}: {
  mailing: T;
  year: string;
  now: Date;
  look: OverviewLook<T>;
  organisation: Organisation;
}) {
  const href = `${look.base}/${mailing.id}`;
  // Its name, as a mail app shows it, before its address; with no name of its own, the address alone.
  const from =
    look.from?.(mailing) ??
    (mailing.imported
      ? (mailing.sentFrom ??
        mailing.fromName ??
        (mailing.oldLetters ? mailingsCopy.mailings.notRecorded : mailingsCopy.mailings.imported))
      : named(mailing.fromName === mailing.sentFrom ? null : mailing.fromName, mailing.sentFrom));
  // Mostly the policy inbox, so also who wrote it, where the look has no From of its own.
  const by = !look.from && mailing.createdBy ? <StaffSentence words={copy.by} email={mailing.createdBy} /> : null;
  const paused = look.paused?.(mailing);
  return (
    <DatedRow
      when={
        <MailingWhen
          organisation={organisation}
          mailing={mailing}
          year={year}
          now={now}
          paused={paused}
          going={look.going?.(mailing)}
        />
      }
      standing={<Standing mailing={mailing} href={href} look={look} paused={Boolean(paused)} />}
    >
      <RowTitle href={href} mark={look.mark?.(mailing)} after={look.after?.(mailing)}>
        {mailing.title || look.untitled}
      </RowTitle>
      <Muted>
        {look.lead?.(mailing)}
        {look.lead && from ? " · " : ""}
        {from}
        {by && (
          <>
            {from ? " · " : ""}
            {by}
          </>
        )}
        {mailing.ask && (
          <>
            {from || by ? " · " : ""}
            {asksCopy.asks.askTo[mailing.askKind!]}{" "}
            <StaffLink href={staffHref.ask(mailing.ask)}>{mailing.askTitle}</StaffLink>
          </>
        )}
      </Muted>
    </DatedRow>
  );
}

/**
 * The list of mailings, in its groups (mailingGroups): those scheduled,
 * sending, drafts and just finished, then the months and years of those
 * done with before, each mailing a row that shows
 * only what matters at its stage. Nothing on it changes a mailing: that's
 * done on the mailing's own page, on purpose. It's as wide as the grid,
 * not the window.
 */
export default function MailingsOverview<T extends MailingBase = MailingSummary>({
  groups,
  now,
  look = MAILINGS_LOOK as unknown as OverviewLook<T>,
  organisation,
}: {
  groups: MailingGroup<T>[];
  now: string;
  look?: OverviewLook<T>;
  organisation: Organisation;
}) {
  if (groups.length === 0) return <Empty>{look.none}</Empty>;
  const year = now.slice(0, 4);
  return (
    <DatedRows>
      {groups.map((group) => (
        <RowGroup key={group.key} id={`mailings-${group.key}`} heading={group.heading}>
          {group.mailings.map((mailing) => (
            <Row
              key={mailing.id}
              mailing={mailing}
              year={year}
              now={new Date(now)}
              look={look}
              organisation={organisation}
            />
          ))}
        </RowGroup>
      ))}
    </DatedRows>
  );
}

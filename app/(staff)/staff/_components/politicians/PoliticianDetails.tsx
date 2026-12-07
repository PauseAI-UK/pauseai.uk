import Image from "next/image";
import StaffLink from "../ui/StaffLink";
import type { ReactNode } from "react";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { asksAgreed, INVITED } from "@/lib/asks/asks";
import { standingWord, asksCopy } from "@/lib/asks/copy";
import type { Ask } from "@/lib/asks/records.server";
import { AskTitle } from "../asks/AskLine";
import { PoliticianAsks, type SetStatus } from "./AskRow";
import CampaignName from "../CampaignName";
import { FieldChanges } from "./FieldChanges";
import type { FieldChange } from "@/lib/field-changes";
import type { EmailBlock } from "@/lib/email/email.server";
import type { OneOffThreadRow } from "@/lib/letters/one-off-emails.server";
import type { LetterSummary, PauseaiLetter, PoliticianLetters, UnsignedLetter } from "@/lib/letters/records.server";
import type { Politician, PoliticianChange } from "@/lib/politicians/records.server";
import { correspondenceThreads, hasReply, type ThreadMessages } from "@/lib/politicians/threads";
import { londonDayTime, staffDate, staffTime } from "@/lib/staff-time";
import styles from "../ui/Details.module.css";
import Band, { BandFact } from "../ui/Band";
import Counts, { type Count } from "../ui/Counts";
import Empty from "../ui/Empty";
import Grid, { Card, Column } from "../ui/Grid";
import Strip from "../ui/Strip";
import Tabs from "../ui/Tabs";
import Withheld from "../ui/Withheld";
import { NationShape, Rosette, StatusDot } from "./PoliticianIcons";
import UnblockForm, { type Unblock } from "../email/UnblockForm";
import NotesCard from "../notes/NotesCard";
import { NoteEntry, type NotesProps } from "../notes/Notes";
import PoliticianCorrespondence from "./PoliticianCorrespondence";
import { statusOf } from "../letters/LetterStatus";
import { Muted } from "@/components/ui/Text";
import ExternalLink from "../ui/ExternalLink";
import type { PoliticianAliases } from "@/lib/politicians/aliases.server";
import PoliticianMarks, { type SetMark } from "./PoliticianMarks";
import {
  AddressesBubble,
  PoliticianEmail,
  SalutationBubble,
  type AliasActions,
  type EditAction,
} from "./PoliticianWriting";
import { bodyOf, officialProfile } from "@/lib/politicians/official-profiles";
import { politiciansCopy } from "./copy";
import { lettersCopy } from "../letters/copy";
import { notesCopy } from "../notes/copy";
import StaffMember from "../ui/StaffMember";
import { emailCopy } from "@/lib/email/copy";

const copy = politiciansCopy.politician;

/** One line of the history: when, to the minute or, with `day`, only the day, and what, already in words. */
type Entry = { key: string; at: Date; day?: boolean; what: ReactNode };

/**
 * When an entry of the audit log happened: an answer dated before it was
 * recorded, as those an import finds already there are, on that day; anything
 * else when it was logged.
 */
function whenOf(change: PoliticianChange): { at: Date; day: boolean } {
  const date = change.action === "set status" && typeof change.details.date === "string" ? change.details.date : "";
  return date && date < londonDayTime(change.at).day
    ? { at: new Date(date), day: true }
    : { at: change.at, day: false };
}

/** A letter: who wrote it, linked to their supporter once they're one, the campaign, and how it ended. */
function Sender({ letter }: { letter: LetterSummary }) {
  return (
    <>
      {letter.supporterId === null ? (
        letter.senderName
      ) : (
        <StaffLink href={`/staff/supporters/people/${letter.supporterId}`}>{letter.senderName}</StaffLink>
      )}
      <Muted>
        {" · "}
        <CampaignName slug={letter.campaign} title={letter.campaignTitle} />
      </Muted>
    </>
  );
}

/** A letter without its sender: its campaign, and how it ended, as words, not a link to the letter. */
function Unsigned({ letter, status }: { letter: UnsignedLetter; status: boolean }) {
  return (
    <Muted>
      {" · "}
      <CampaignName slug={letter.campaign} title={letter.campaignTitle} linked={false} />
      {status && <> · {statusOf(letter.status)}</>}
    </Muted>
  );
}

/**
 * The letters as history: each written, and each answered, as its own
 * line. With their senders, each names who wrote it, its status, and a link to
 * the letter's page; without, only the campaign and the status.
 */
function letterEntries({ senders, letters }: PoliticianLetters): Entry[] {
  const lines = (letter: LetterSummary | UnsignedLetter, written: ReactNode, replied: ReactNode): Entry[] => [
    { key: `letter-${letter.id}`, at: letter.createdAt, what: written },
    ...(letter.repliedAt ? [{ key: `replied-${letter.id}`, at: letter.repliedAt, what: replied }] : []),
  ];
  if (!senders) {
    return letters.flatMap((letter) =>
      lines(
        letter,
        <>
          <Withheld>{copy.history.unsignedLetter}</Withheld>
          <Unsigned letter={letter} status />
        </>,
        <>
          <Withheld>{copy.history["unsigned-letter-replied"]}</Withheld>
          <Unsigned letter={letter} status={false} />
        </>,
      ),
    );
  }
  return letters.flatMap((letter) =>
    lines(
      letter,
      <>
        {copy.history.letter} <Sender letter={letter} />
        <Muted>
          {" · "}
          {statusOf(letter.status)}
          {" · "}
          <StaffLink href={`/staff/supporters/campaigns/letters/${letter.id}`}>{staffVocabulary.theLetter}</StaffLink>
        </Muted>
      </>,
      <>
        {copy.history["letter-replied"]} <Sender letter={letter} />
        <Muted>
          {" · "}
          <StaffLink href={`/staff/supporters/campaigns/letters/${letter.id}`}>{staffVocabulary.theLetter}</StaffLink>
        </Muted>
      </>,
    ),
  );
}

/**
 * PauseAI's letters, each a line: the mailing, whether it was personalised,
 * how it stands, and a link to the letter's page under its mailing.
 */
function pauseaiEntries(letters: PauseaiLetter[]): Entry[] {
  return letters.map((letter) => ({
    key: `pauseai-${letter.id}`,
    at: letter.at,
    what: (
      <>
        {copy.history["pauseai-letter"]}{" "}
        <StaffLink href={`/staff/politicians/mailings/${letter.mailingId}`}>{letter.mailing}</StaffLink>
        <Muted>
          {letter.personalised && ` · ${copy.personalised}`}
          {" · "}
          {statusOf(letter.status)}
          {" · "}
          <StaffLink href={`/staff/politicians/mailings/${letter.mailingId}/letters/${letter.id}`}>
            {staffVocabulary.theLetter}
          </StaffLink>
        </Muted>
      </>
    ),
  }));
}

/** Stands in for the answer in the copy's words, to put the answer's link there. */
const ANSWER = "\u0000";

/**
 * What an entry of the audit log about them says, beyond its kind: the
 * status, the note, the reason. An answer leads to everyone who gave it to
 * that ask, and the ask to the letter or event; a blocked address, to
 * Addresses to fix, searched for it.
 */
function Detail({ change, asks }: { change: PoliticianChange; asks: Ask[] }) {
  const { details } = change;
  const text = (key: string) => (typeof details[key] === "string" ? (details[key] as string) : "");
  switch (change.action) {
    case "set status": {
      const ask = asks.find((a) => a.slug === details.ask);
      // That they were asked is in the words of the ask's kind, as it is in the asks card; for an ask since
      // deleted, a letter's, "asked", which is true of either kind.
      const label =
        details.status === INVITED
          ? standingWord(INVITED, ask?.kind ?? "letter")
          : (asksCopy.statuses[text("status")] ?? text("status"));
      const words = details.status === null ? copy.statusCleared : copy.statusSet(ANSWER);
      const [lead, rest = ""] = words.before.split(ANSWER);
      return (
        <>
          {lead}
          {words.before.includes(ANSWER) && label}
          {rest}
          {/* Logged by ask, or, before asks, by campaign. The ask leads where it does in the asks card. */}
          {ask ? <AskTitle ask={ask} /> : details.ask ? text("ask") : <CampaignName slug={text("campaign")} />}
          {words.after}
          {text("note") && <Muted> · {text("note")}</Muted>}
        </>
      );
    }
    case "add politician":
    case "edit politician":
      return (
        <>
          {text("name")}
          {details.changed ? (
            <>
              <Muted> · </Muted>
              <FieldChanges changed={details.changed as Record<string, FieldChange>} />
              {/* A staff member's change of salutation or email says why. */}
              {text("note") && <Muted> · {text("note")}</Muted>}
            </>
          ) : (
            text("email") && <Muted> · {text("email")}</Muted>
          )}
        </>
      );
    case "block address":
    case "unblock address": {
      const kind = emailCopy.emails.kinds[text("kind")] ?? text("kind");
      // An unblock has a note, and a block the kind of problem.
      return (
        <>
          <StaffLink href={`/staff/politicians/addresses-to-fix?q=${encodeURIComponent(text("address"))}`}>
            {text("address")}
          </StaffLink>
          <Muted> · {kind || text("note")}</Muted>
        </>
      );
    }
    // One of their addresses staff added, and why, or removed: which.
    case "add politician address":
    case "remove politician address":
      return (
        <>
          {text("address")}
          {text("note") && <Muted> · {text("note")}</Muted>}
        </>
      );
    default:
      return <>{text("note")}</>;
  }
}

/**
 * The band at the top of their page: their name, and under it what they are; at its
 * top right, quietly, where their record came from, linked to their page on
 * their body's site; then their party, whether they're in office, their nation
 * and how to write to them; and how many asks they agreed to (asksAgreed),
 * then roughly how many emails went each way, when any did, each leading to
 * Correspondence.
 */
function PoliticianBand({
  politician,
  emailCounts,
  email,
  salutation,
}: {
  politician: Politician;
  emailCounts: Count[];
  /** Their email, with its bubble of their other addresses where staff can change them. */
  email: ReactNode;
  /** Their salutation, quietly under their email, with its bubble to change it. */
  salutation: ReactNode;
}) {
  const inOffice = politician.status === "in_office";
  const body = bodyOf(politician.house);
  const profile = officialProfile(politician);
  const source = politician.isTest
    ? copy.sources.test
    : profile && body
      ? copy.sources[body]
      : politician.airtableId
        ? copy.sources.airtable
        : copy.sources.staff;
  return (
    <Band
      className={styles.band}
      lead={
        politician.photoUrl && (
          // From their body's site, as it gives it (lib/politicians/import-changes.ts, photoAddress), by way of the
          // image CDN, which keeps a copy at the size shown: some bodies' are big and slow to come. Unnamed, as
          // their name is the title beside it. Its box is the CSS's, 4 by 5.
          <Image className={styles.photo} src={politician.photoUrl} alt="" width={116} height={145} loading="eager" />
        )
      }
      title={politician.name}
      subtitle={copy.role(copy.roles[politician.house], politician.constituency, inOffice)}
      corner={
        <>
          {copy.source} {profile ? <ExternalLink href={profile}>{source}</ExternalLink> : source}
        </>
      }
      aside={
        <Counts
          counts={[
            // First, as it matters most, and as the politicians list's columns have it.
            {
              key: "asks",
              n: asksAgreed(politician.statuses),
              label: copy.band.asksAgreed(asksAgreed(politician.statuses)),
              // Good news, so green, as an answered letter's count is; none stays grey.
              tone: "green",
              href: `/staff/politicians/people/${politician.id}#asks-title`,
            },
            ...emailCounts,
          ]}
        />
      }
    >
      <BandFact label={politiciansCopy.fields.party}>
        {politician.party && (
          <span className={styles.withIcon}>
            <Rosette party={politician.party} />
            {politician.party}
          </span>
        )}
      </BandFact>
      <BandFact label={copy.status}>
        <span className={styles.withIcon}>
          <StatusDot inOffice={inOffice} />
          {politiciansCopy.personStatuses[politician.status]}
        </span>
      </BandFact>
      <BandFact label={copy.country}>
        {politician.country && (
          <span className={styles.withIcon}>
            <NationShape country={politician.country} />
            {politiciansCopy.countries[politician.country]}
          </span>
        )}
      </BandFact>
      <BandFact label={politiciansCopy.fields.email} detail={salutation}>
        {email}
      </BandFact>
    </Band>
  );
}

const NO_MESSAGES: ThreadMessages = { subjects: {}, letters: {}, oneOffs: {} };

/**
 * A politician's page, laid out like a supporter's: the band of who they
 * are (PoliticianBand); if their address is blocked, why, and a way to
 * unblock it; then their correspondence (PoliticianCorrespondence); and
 * beside it the card of their answer to each ask, with the button to change
 * one staff record, the card of staff's notes (NotesCard), Airtable's among
 * them, and the card of the marks on them (PoliticianMarks). Under those, folded as a
 * supporter's are, their history, newest first: the letters written to them,
 * the replies, PauseAI's emails, one-off threads, staff's notes and their
 * answers, the letters' senders only when it's given them; then what changed
 * their record.
 */
export default function PoliticianDetails({
  politician,
  asks,
  setStatus,
  block,
  unblock,
  letters,
  pauseaiLetters = [],
  oneOffs = [],
  messages = NO_MESSAGES,
  history,
  setMark,
  editDetails,
  notes,
  onlyReplies = false,
  aliases,
  aliasesOpen = false,
  aliasActions,
}: {
  politician: Politician;
  /** Every ask, by the asks table's order. */
  asks: Ask[];
  /** Sets their answer to an ask staff record: politicianId, ask, status (blank to clear), note. */
  setStatus: SetStatus;
  block?: EmailBlock;
  unblock: Unblock;
  /** Their letters, with who sent each only for staff with `supporters`. */
  letters: PoliticianLetters;
  /** PauseAI's letters to them. */
  pauseaiLetters?: PauseaiLetter[];
  /** Their one-off emails. */
  oneOffs?: OneOffThreadRow[];
  /** What's known of each letter's and thread's messages. */
  messages?: ThreadMessages;
  history: PoliticianChange[];
  /** Turns one of the marks on or off: politicianId, mark, on. */
  setMark?: SetMark;
  /** Saves what staff edit of their details (PoliticianWriting), or says why not. */
  editDetails?: EditAction;
  /** Staff's notes on them, and what adding and changing them needs. */
  notes?: NotesProps;
  /** Correspondence shows only the threads they've really replied on, as Emails from them leads to. */
  onlyReplies?: boolean;
  /** Their aliases, at the foot of the page, with what changes them. */
  aliases?: PoliticianAliases;
  /** Whether the aliases are open, as when their email's link led here. */
  aliasesOpen?: boolean;
  aliasActions?: AliasActions;
}) {
  const entries: Entry[] = [
    ...letterEntries(letters),
    ...pauseaiEntries(pauseaiLetters),
    ...oneOffs.map((thread) => {
      const from = thread.someoneElse && messages.oneOffs[thread.id]?.find((step) => step.who === "other")?.name;
      return {
        key: `one-off-${thread.id}`,
        at: thread.latestAt,
        what: (
          <>
            {from ? copy.emailFrom(from) : lettersCopy.oneOff.title}:{" "}
            {thread.subject === null ? (
              <Withheld>{lettersCopy.oneOff.hidden}</Withheld>
            ) : (
              <>
                {thread.subject || lettersCopy.oneOff.noSubject}
                <Muted>
                  {" · "}
                  <StaffLink href={`/staff/politicians/correspondence/one-off/${thread.id}`}>
                    {lettersCopy.allLetters.theThread}
                  </StaffLink>
                </Muted>
              </>
            )}
          </>
        ),
      };
    }),
    ...(notes?.notes ?? []).map((note) => ({
      key: `note-${note.id}`,
      at: note.createdAt,
      what: (
        <>
          {note.body}{" "}
          <Muted>
            · {notesCopy.notes.kind} · <StaffMember email={note.writtenBy} />
          </Muted>
        </>
      ),
    })),
    ...history
      .filter((change) => change.action === "set status")
      .map((change) => ({
        key: `change-${change.id}`,
        ...whenOf(change),
        what: (
          <>
            <Detail change={change} asks={asks} />{" "}
            <Muted>
              · <StaffMember email={change.actor} />
            </Muted>
          </>
        ),
      })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const changes = history
    .filter((change) => change.action !== "set status")
    .map((change) => ({
      ...change,
      what: (
        <>
          {copy.history[change.action] ?? change.action} <Detail change={change} asks={asks} />
        </>
      ),
    }));
  const threads = correspondenceThreads({ letters, pauseaiLetters, oneOffs, messages });
  const emailCounts: Count[] = [
    {
      key: "to-them",
      n: politician.emailsToThem,
      label: copy.band.emailsToThem,
      href: `/staff/politicians/people/${politician.id}#correspondence-title`,
    },
    {
      key: "from-them",
      n: politician.emailsFromThem,
      label: copy.band.emailsFromThem,
      href: `/staff/politicians/people/${politician.id}${onlyReplies ? "" : "?correspondence=replies"}`,
      current: onlyReplies,
    },
  ].filter((count) => count.n > 0);
  return (
    <>
      <PoliticianBand
        politician={politician}
        emailCounts={emailCounts}
        email={
          aliases && aliasActions ? (
            <AddressesBubble
              politician={politician}
              aliases={aliases}
              actions={aliasActions}
              setEmail={editDetails && !politician.isTest ? editDetails : undefined}
              open={aliasesOpen}
            />
          ) : politician.email ? (
            <PoliticianEmail email={politician.email} />
          ) : (
            politiciansCopy.politicians.noEmail
          )
        }
        salutation={<SalutationBubble politician={politician} action={politician.isTest ? undefined : editDetails} />}
      />
      {block && (
        <section className={styles.blocked} aria-labelledby="blocked-title">
          <Strip tone="red">
            <h2 id="blocked-title">{copy.blocked.title}</h2>
            <p>
              {copy.blocked.why.before}
              <strong>{block.address}</strong>
              {copy.blocked.why.after(block.reason, staffTime(block.since))}
            </p>
            <div className={styles.fixes}>
              {block.canReset && editDetails && !politician.isTest && (
                <div>
                  <h3>{copy.blocked.wrong.title}</h3>
                  <p>
                    {copy.blocked.wrong.before}
                    <StaffLink href={`/staff/politicians/people/${politician.id}?aliases=open`}>
                      {copy.blocked.wrong.link}
                    </StaffLink>
                    {copy.blocked.wrong.after}
                  </p>
                </div>
              )}
              <div>
                <h3>{copy.blocked.right.title}</h3>
                {block.canReset && <p>{copy.blocked.right.text}</p>}
                <UnblockForm block={block} action={unblock} />
              </div>
            </div>
          </Strip>
        </section>
      )}

      <div className={styles.scrollRoom}>
        <Grid>
          <Card
            span={4}
            title={copy.correspondence.title}
            id="correspondence-title"
            action={
              (onlyReplies || threads.some(hasReply)) && (
                <Tabs
                  label={copy.correspondence.title}
                  current={onlyReplies ? "replies" : "all"}
                  tabs={[
                    {
                      key: "all",
                      label: copy.correspondence.allEmails,
                      href: `/staff/politicians/people/${politician.id}#correspondence-title`,
                    },
                    {
                      key: "replies",
                      label: copy.correspondence.repliesOnly,
                      href: `/staff/politicians/people/${politician.id}?correspondence=replies#correspondence-title`,
                    },
                  ]}
                />
              )
            }
          >
            <PoliticianCorrespondence threads={onlyReplies ? threads.filter(hasReply) : threads} />
          </Card>
          <Column span={2}>
            <Card look="aside" title={copy.statusesTitle} id="asks-title">
              <PoliticianAsks politician={politician} asks={asks} setStatus={setStatus} />
            </Card>
            <NotesCard
              target={{ name: "politicianId", value: politician.id }}
              writer={notes?.reader.email ?? ""}
              add={notes?.add}
            >
              {(notes?.notes ?? []).map((note) => (
                <li key={note.id}>
                  <NoteEntry note={note} {...notes!} />
                </li>
              ))}
            </NotesCard>
            <Card look="aside" title={copy.marks} id="marks-title">
              <PoliticianMarks politician={politician} setMark={setMark} />
            </Card>
          </Column>
        </Grid>
        <div className={styles.foot}>
          <details className={styles.footRow}>
            <summary>
              <h2 id="history-title">{copy.historyTitle}</h2> <span className={styles.count}>{entries.length}</span>
            </summary>
            {entries.length === 0 ? (
              <Empty>{copy.noHistory}</Empty>
            ) : (
              <ol className={styles.history} aria-labelledby="history-title">
                {entries.map((entry) => (
                  <li key={entry.key}>
                    <span className={styles.when}>{entry.day ? staffDate(entry.at) : staffTime(entry.at)}</span>
                    <div>{entry.what}</div>
                  </li>
                ))}
              </ol>
            )}
          </details>
          {changes.length > 0 && (
            <details className={styles.footRow}>
              <summary>
                <h2 id="record-changes">{copy.recordTitle}</h2> <span className={styles.count}>{changes.length}</span>
              </summary>
              <ol
                className={politician.status === "in_office" ? styles.timeline : `${styles.timeline} ${styles.ended}`}
              >
                {changes.map((change) => (
                  <li key={change.id}>
                    <span>{change.what}</span>
                    <span className={styles.timelineWhen}>
                      {staffTime(change.at)} · <StaffMember email={change.actor} />
                    </span>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      </div>
    </>
  );
}

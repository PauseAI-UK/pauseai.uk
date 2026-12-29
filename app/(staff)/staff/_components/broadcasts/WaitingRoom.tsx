import type { Organisation } from "@/lib/organisations";
import Bubble from "@/components/ui/Bubble";
import { buttonClass } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import { phoneWords } from "@/lib/phone";
import { staffTime } from "@/lib/staff-time";
import { cameFromWords, waitingRoomCopy } from "@/lib/broadcasts/waiting-room-copy";
import { kindWords } from "@/lib/broadcasts/whatsapp-messages";
import { chatLink, WAITING_ROOM_PATH, WAITING_STATES, type WaitingState } from "@/lib/broadcasts/waiting-room";
import type { Waiting } from "@/lib/email/notification-kinds";
import type { CommunityLink, DecisionRefusal, WaitingPerson } from "@/lib/broadcasts/waiting-room.server";
import CommunityLinkForm from "./CommunityLinkForm";
import WaitingAnswer, { type WaitingAnswerActions } from "./WaitingAnswer";
import Empty from "../ui/Empty";
import ExternalLink from "../ui/ExternalLink";
import Grid, { Card, Column } from "../ui/Grid";
import Rows, { FoldRow } from "../ui/Rows";
import Shortened, { cutAtWord } from "../ui/Shortened";
import { Refusal, ResultForm } from "../ui/ResultForm";
import StaffLink from "../ui/StaffLink";
import { StaffSentence } from "../ui/StaffMember";
import Tabs from "../ui/Tabs";
import styles from "./WaitingRoom.module.css";

const copy = waitingRoomCopy.page;

/** The Server Actions the page's buttons send. */
export type WaitingRoomActions = WaitingAnswerActions & {
  letIn: (form: FormData) => Promise<FormResult<DecisionRefusal>>;
  dismiss: (form: FormData) => Promise<FormResult<"gone">>;
  setLink: (form: FormData) => Promise<FormResult<"not-a-link">>;
};

/** Who someone is: their WhatsApp name, else their number as people in the organisation's country write it. */
const whoOf = (person: WaitingPerson, { country }: Organisation) =>
  person.profileName || phoneWords(person.number, country);

/** Who decided, and when: a staff member, or the check. */
function Decided({ person, organisation }: { person: WaitingPerson; organisation: Organisation }) {
  const when = staffTime(person.decidedAt!, organisation);
  if (!person.decidedBy) return <p className={styles.quiet}>{copy.letInByCheck(when)}</p>;
  const words = person.state === "dismissed" ? copy.dismissedBy : copy.letInBy;
  return (
    <p className={styles.quiet}>
      <StaffSentence words={(who) => words(who, when)} email={person.decidedBy} />
    </p>
  );
}

/**
 * Opens a chat with them in the staff member's own WhatsApp, for someone
 * WhatsApp won't let our number write to: the message that gives the
 * community's link typed, once one is set. The site doesn't see what's sent,
 * so nothing here changes.
 */
function MessageButton({ person, link }: { person: WaitingPerson; link?: CommunityLink }) {
  return (
    <ExternalLink
      href={chatLink(person.number, link && waitingRoomCopy.texts.link(link.link))}
      className={buttonClass({ variant: person.state === "let-in" ? "ghost" : "primary", size: "small", fit: true })}
    >
      {copy.message}
    </ExternalLink>
  );
}

/**
 * Let in and Dismiss, for someone held or who hasn't replied; not a stray
 * number, which hasn't asked to join. Once WhatsApp won't take the link from
 * our number, a message from the staff member's own is in Let in's place.
 */
function Buttons({
  person,
  link,
  actions,
}: {
  person: WaitingPerson;
  link?: CommunityLink;
  actions: WaitingRoomActions;
}) {
  return (
    <>
      {person.answerable ? (
        <ResultForm action={actions.letIn} says={copy.refused} atTop={["gone"]}>
          <input type="hidden" name="id" value={person.id} />
          <SubmitButton variant="primary" size="small">
            {copy.letIn}
          </SubmitButton>
          <Refusal />
        </ResultForm>
      ) : (
        <MessageButton person={person} link={link} />
      )}
      <ResultForm action={actions.dismiss} says={{ gone: copy.refused.gone }} atTop={["gone"]}>
        <input type="hidden" name="id" value={person.id} />
        <SubmitButton variant="ghost" size="small">
          {copy.dismiss}
        </SubmitButton>
        <Refusal />
      </ResultForm>
    </>
  );
}

/** Whether someone let in is still without the link, and WhatsApp won't take it from our number. */
const needsLink = (person: WaitingPerson) => person.state === "let-in" && !person.linkSentAt && !person.answerable;

/**
 * What they've said since the message that asked to join, or for someone
 * let in who's waiting for staff, since our last message; on one line, cut
 * short where it's long; or that they haven't replied.
 */
function replyLine(person: WaitingPerson): string {
  const since = person.toAnswer ? person.messages.findLastIndex((message) => message.ours) + 1 : 0;
  const said = person.messages
    .slice(since)
    .filter((message) => !message.ours)
    // Not the message that asked to join; a stray number's first is what it said.
    .slice(person.toAnswer || person.state === "stray" ? 0 : 1)
    .map((message) => [kindWords(message.kind), message.body].filter(Boolean).join(" "))
    .join(" ");
  if (!said) return copy.noReply;
  const short = cutAtWord(said, REPLY_LINE);
  return short ? `${short}…` : said;
}

/** How many characters of their reply a closed row shows. */
const REPLY_LINE = 140;

/**
 * One person, a row: who, their name a link to their supporter page once
 * they're one, their reply, and when they asked or were decided; opened, a
 * box as wide as a broadcast's thread, with where from, their chat, and
 * what's become of them, or the buttons to decide; and for those to check,
 * the buttons to answer them, the answer under the chat. Rows of those to
 * check start open; not those held whom staff have answered, gone quiet;
 * and the row a link asks for (`opened`).
 */
function Person({
  person,
  link,
  actions,
  organisation,
  viewer,
  opened,
}: {
  person: WaitingPerson;
  link?: CommunityLink;
  actions: WaitingRoomActions;
  organisation: Organisation;
  viewer: string;
  opened: boolean;
}) {
  const deciding = person.state === "held" || person.state === "asked";
  const facts = [
    phoneWords(person.number, organisation.country),
    person.cameFrom && cameFromWords(person.cameFrom),
    staffTime(person.askedAt, organisation),
  ];
  return (
    <FoldRow
      id={`waiting-${person.id}`}
      open={opened || (person.state === "held" && !person.waitsOnThem) || person.toAnswer}
      half
      title={
        person.supporterId ? (
          <StaffLink href={`/staff/supporters/people/${person.supporterId}`}>{whoOf(person, organisation)}</StaffLink>
        ) : (
          whoOf(person, organisation)
        )
      }
      second={replyLine(person)}
      end={staffTime(person.decidedAt ?? person.askedAt, organisation)}
    >
      <Card>
        <p className={styles.quiet}>{facts.filter(Boolean).join(" · ")}</p>
        <WaitingAnswer
          person={person}
          actions={actions}
          viewer={viewer}
          closedNote={deciding ? copy.messageInstead : undefined}
          decide={
            deciding ? (
              <Buttons person={person} link={link} actions={actions} />
            ) : (
              needsLink(person) && <MessageButton person={person} link={link} />
            )
          }
        >
          {person.state === "held" && (
            <p className={styles.why}>
              <strong>{copy.heldWhy}:</strong> {person.heldWhy ?? copy.heldUnasked}
            </p>
          )}
          {person.state === "stray" && <p className={styles.why}>{copy.strayWhy}</p>}
          {person.decidedAt && <Decided organisation={organisation} person={person} />}
          {person.state === "let-in" && !person.linkSentAt && <p className={styles.quiet}>{copy.linkNotSent}</p>}
        </WaitingAnswer>
      </Card>
    </FoldRow>
  );
}

/**
 * The page's button at its top right, for the community's link: it opens a
 * bubble with the link, who set it and when, or that none is set, and the
 * form to set another.
 */
/** The most of the community's link its bubble shows before it's cut short (Shortened). */
const LINK_LENGTH = 40;

/** The community's link, cut short with "…" that unfolds the whole of it where it's long (ui/Shortened). */
function CommunityAddress({ link }: { link: string }) {
  const short = cutAtWord(link, LINK_LENGTH);
  return short ? <Shortened short={short} whole={link} /> : <>{link}</>;
}

export function CommunityLinkButton({
  link,
  setLink,
  organisation,
}: {
  link?: CommunityLink;
  setLink: WaitingRoomActions["setLink"];
  organisation: Organisation;
}) {
  return (
    <Bubble
      id="community-link"
      trigger={buttonClass({ variant: link ? "ghost" : "primary", size: "small", fit: true })}
      label={link ? copy.link.title : copy.link.set}
      className={styles.linkBubbleBox}
    >
      <div className={styles.linkBubble}>
        {link && (
          <>
            <p className={styles.link}>
              <CommunityAddress link={link.link.replace(/^https:\/\//, "")} />
            </p>
            <p className={styles.quiet}>
              <StaffSentence
                words={(who) => copy.link.setBy(who, staffTime(link.setAt, organisation))}
                email={link.setBy}
              />
            </p>
          </>
        )}
        <CommunityLinkForm setLink={setLink} />
      </div>
    </Bubble>
  );
}

/**
 * The WhatsApp waiting room, under its page head, whose button is the
 * community's link (CommunityLinkButton): tabs of who's held, let in,
 * dismissed or hasn't replied, with how many are to check where there are
 * any; and the tab's people, newest first, a row each that opens on their
 * chat, and for those not yet decided, buttons to let them in or dismiss
 * them.
 */
export default function WaitingRoom({
  state,
  people,
  link,
  counts,
  waiting,
  actions,
  organisation,
  viewer,
  opened,
}: {
  /** The staff member looking, whom a reply sent from here names as its sender till the page next loads. */
  viewer: string;
  /** The person a link asks for, whose row starts open. */
  opened?: number;
  state: WaitingState;
  people: WaitingPerson[];
  /** The community's link, or none while it isn't set. */
  link?: CommunityLink;
  counts: Record<WaitingState, number>;
  /**
   * How many wait on the waiting room for the viewer and for others, as the
   * sidebar counts them: those to check are counted in orange if any are the
   * viewer's, else grey. None, as in the gallery, is the viewer's.
   */
  waiting?: Waiting;
  actions: WaitingRoomActions;
  organisation: Organisation;
}) {
  const tabs = WAITING_STATES.map((key) => ({
    key,
    label: copy.tabs[key],
    href: key === "held" ? WAITING_ROOM_PATH : `${WAITING_ROOM_PATH}?show=${key}`,
    // Only those to check are counted, as they wait for staff; none, no count.
    badge: key === "held" ? counts.held || undefined : undefined,
    badgeTone: !waiting || waiting.yours > 0 ? ("orange" as const) : ("grey" as const),
  }));
  return (
    <>
      <Tabs label={copy.tabsLabel} tabs={tabs} current={state} />
      {people.length === 0 ? (
        <Empty>{copy.none[state]}</Empty>
      ) : (
        <Grid>
          <Column span={6}>
            <Rows label={copy.tabs[state]} onPage>
              {people.map((person) => (
                <Person
                  organisation={organisation}
                  key={person.id}
                  person={person}
                  link={link}
                  actions={actions}
                  viewer={viewer}
                  opened={person.id === opened}
                />
              ))}
            </Rows>
          </Column>
        </Grid>
      )}
    </>
  );
}

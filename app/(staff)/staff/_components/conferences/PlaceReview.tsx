import { staffHref } from "@/lib/staff-links";
import type { Organisation } from "@/lib/organisations";
import { Fragment } from "react";
import { buttonClass } from "@/components/ui/Button";
import Tag from "@/components/ui/Tag";
import { Muted } from "@/components/ui/Text";
import { staffDate, staffDateSpan, staffTime } from "@/lib/staff-time";
import { reviewHref, type PlaceReview as Review, type WaitingPerson } from "@/lib/conferences/waiting";
import { supportersCopy } from "../supporters/copy";
import Band, { BandFact } from "../ui/Band";
import Empty from "../ui/Empty";
import Grid, { Card, Column } from "../ui/Grid";
import Rows, { Row } from "../ui/Rows";
import PageHead from "../ui/PageHead";
import StaffLink from "../ui/StaffLink";
import { eventsCopy } from "../events/copy";
import { GUEST_TONES } from "../events/EventRecord";
import { conferencesCopy } from "./copy";
import { Decide, Decisions, type DecideAction } from "./Decide";
import When from "../ui/When";
import styles from "./PlaceReview.module.css";

const copy = conferencesCopy.review;
const supporter = supportersCopy.supporters.detail;

/** What someone asks for, in a word or two, and when they applied: a line under their name in the queue. */
function asksFor(person: WaitingPerson, organisation: Organisation): string {
  return copy.queueLine(person.places.length, person.bed, staffDate(person.since, organisation));
}

/**
 * Everyone in the queue, a link each to them on the review, the one on show
 * marked: a list beside them where the page is wide; on a phone, a line of
 * where they are in it, which opens the list.
 */
function Queue({ id, review, organisation }: { id: number; review: Review; organisation: Organisation }) {
  const list = (
    <ul className={styles.queue}>
      {review.queue.map((one) => (
        <li key={one.key}>
          <StaffLink
            className={styles.queued}
            href={reviewHref(id, one.key)}
            aria-current={one.key === review.person!.key ? "page" : undefined}
          >
            <strong>{one.name}</strong>
            <Muted>{asksFor(one, organisation)}</Muted>
          </StaffLink>
        </li>
      ))}
    </ul>
  );
  const where = copy.position(review.position, review.queue.length);
  return (
    <nav aria-label={copy.queue}>
      <div className={styles.wide}>
        <p className={styles.where}>{where}</p>
        {list}
      </div>
      <details className={styles.narrow}>
        <summary className={styles.where}>{where}</summary>
        {list}
      </details>
    </nav>
  );
}

/** The arrows to whoever's before and after them in the queue, each named for a screen reader; none for one alone. */
function Steps({ id, review }: { id: number; review: Review }) {
  if (!review.previous || !review.next) return null;
  return (
    <span className={styles.steps}>
      <StaffLink
        className={STEP}
        href={reviewHref(id, review.previous.key)}
        aria-label={copy.previous(review.previous.name)}
      >
        ‹
      </StaffLink>
      <StaffLink className={STEP} href={reviewHref(id, review.next.key)} aria-label={copy.next(review.next.name)}>
        ›
      </StaffLink>
    </span>
  );
}

/** The look of the arrows: small quiet buttons. */
const STEP = buttonClass({ variant: "ghost", size: "small", fit: true });

/**
 * A conference's review of places and beds, one person at a time: the
 * queue at the left (Queue); at the right their band, their name leading to
 * their supporter page where they have one, with the arrows through the
 * queue, and as its facts their address, when they applied and what
 * they've done with us, as their supporter page says it; then a card of what they ask for, a row
 * each, Approve and Decline at its right: each place, then their bed; and a
 * card of their answers to the conference's form, or that they registered
 * on Luma without it. Deciding the last thing they ask for brings the next
 * one up, and the top of the page says what was decided (Decisions). With
 * nobody waiting, it says so. At a conference with no nights form
 * (`nightsForm`), a bed's row says so, and its Approve can't be pressed.
 */
export default function PlaceReview({
  conference,
  review,
  decide,
  nightsForm,
  organisation,
}: {
  /** The conference: its ID, for the review's links, and its slug, which Approve and Decline send. */
  conference: { id: number; slug: string };
  /** The review. */
  review: Review;
  /** What Approve and Decline send, for a place and for a bed. */
  decide: { place: DecideAction; bed: DecideAction };
  /** Whether the conference has a nights form, for the email approving a bed to link to (hasNightsForm). */
  nightsForm: boolean;
  organisation: Organisation;
}) {
  return (
    <Decisions>
      {review.person ? (
        <Person
          organisation={organisation}
          conference={conference}
          review={review}
          decide={decide}
          nightsForm={nightsForm}
        />
      ) : (
        <Nobody />
      )}
    </Decisions>
  );
}

/** The review with nobody waiting. */
function Nobody() {
  return (
    <>
      <PageHead>{copy.title}</PageHead>
      <Empty>{copy.none}</Empty>
    </>
  );
}

/** The review at its person on show (PlaceReview). */
function Person({
  conference,
  review,
  decide,
  nightsForm,
  organisation,
}: {
  conference: { id: number; slug: string };
  review: Review;
  decide: { place: DecideAction; bed: DecideAction };
  nightsForm: boolean;
  organisation: Organisation;
}) {
  const person = review.person!;
  const active = staffDateSpan(person.firstSeen, person.lastActive, organisation);
  return (
    <Grid>
      <Column span={2}>
        <Queue organisation={organisation} id={conference.id} review={review} />
      </Column>
      <Column span={4}>
        <Band
          title={
            person.supporter === null ? (
              person.name
            ) : (
              <StaffLink href={staffHref.supporter(person.supporter)}>{person.name}</StaffLink>
            )
          }
          corner={<Steps id={conference.id} review={review} />}
        >
          <BandFact label={conferencesCopy.conference.signups.email}>{person.email}</BandFact>
          <BandFact label={copy.applied}>
            <When at={person.since} show="day" />
          </BandFact>
          <BandFact label={supporter.active} detail={person.firstSource && supporter.firstCame[person.firstSource]}>
            {active}
          </BandFact>
          <BandFact label={copy.events}>{person.events || undefined}</BandFact>
          <BandFact label={copy.letters}>{person.letters || undefined}</BandFact>
          <BandFact label={copy.member}>{person.member && copy.yes}</BandFact>
          <BandFact label={copy.notes}>{person.notes || undefined}</BandFact>
        </Band>
        <Card title={copy.requestsTitle}>
          <Rows label={copy.requestsTitle}>
            {person.places.map((place) => (
              <Row
                key={place.guest}
                second={copy.place(staffTime(place.startAt, organisation))}
                wideEnd
                end={
                  <Decide
                    name={person.name}
                    what="place"
                    fields={{ slug: conference.slug, guest: place.guest, event: place.event }}
                    decide={decide.place}
                  />
                }
              >
                {place.eventName}
              </Row>
            ))}
            {person.bed && (
              <Row
                second={nightsForm ? copy.bedLine : copy.noForm}
                wideEnd
                end={
                  <Decide
                    name={person.name}
                    what="bed"
                    fields={{ slug: conference.slug, signup: person.signup! }}
                    decide={decide.bed}
                    approvable={nightsForm}
                  />
                }
              >
                {copy.bed}
              </Row>
            )}
          </Rows>
        </Card>
        <Card title={copy.answersTitle}>
          {person.signup === null ? (
            <Muted>{copy.onLumaOnly}</Muted>
          ) : person.answers.length > 0 ? (
            <dl className={styles.answers}>
              {person.answers.map((answer) => (
                <Fragment key={answer.question}>
                  <dt>{answer.question}</dt>
                  <dd>{answer.answer}</dd>
                </Fragment>
              ))}
            </dl>
          ) : (
            <Muted>{copy.noAnswers}</Muted>
          )}
        </Card>
        {person.bigEvents.length > 0 && (
          <Card title={copy.bigEventsTitle}>
            <Rows label={copy.bigEventsTitle}>
              {person.bigEvents.map((place) => (
                <Row
                  key={place.event}
                  second={staffTime(place.startAt, organisation)}
                  end={
                    // Not registered is grey, as declined is: nothing amiss, just not going.
                    place.status ? (
                      <Tag tone={GUEST_TONES[place.status]}>{eventsCopy.event.statuses[place.status]}</Tag>
                    ) : (
                      <Tag>{copy.notRegistered}</Tag>
                    )
                  }
                >
                  <StaffLink href={staffHref.event(place.event)}>{place.eventName}</StaffLink>
                </Row>
              ))}
            </Rows>
          </Card>
        )}
      </Column>
    </Grid>
  );
}

import { Fragment } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Muted } from "@/components/ui/Text";
import type { FormResult } from "@/lib/form-result";
import { staffDate, staffDateSpan, staffTime } from "@/lib/staff-time";
import {
  reviewHref,
  type PlaceDecision,
  type PlaceReview as Review,
  type WaitingPerson,
  type WaitingPlace,
} from "@/lib/conferences/waiting";
import { supportersCopy } from "@/lib/supporters/copy";
import Band, { BandFact } from "../ui/Band";
import Empty from "../ui/Empty";
import Grid, { Card, Column } from "../ui/Grid";
import Rows, { Row } from "../ui/Rows";
import PageHead from "../ui/PageHead";
import { Refusal, ResultForm } from "../ui/ResultForm";
import StaffLink from "../ui/StaffLink";
import Withheld from "../ui/Withheld";
import { conferencesCopy } from "./copy";
import styles from "./PlaceReview.module.css";

const copy = conferencesCopy.review;
const supporter = supportersCopy.supporters.detail;

/** What Approve and Decline send. */
export type DecidePlace = (form: FormData) => Promise<FormResult<"gone" | "luma">>;

/** Approve and Decline for a place, each its own form, as staff press each one they mean. */
function Decide({ slug, place, decide }: { slug: string; place: WaitingPlace; decide: DecidePlace }) {
  const buttons: [PlaceDecision, "primary" | "ghost"][] = [
    ["approved", "primary"],
    ["declined", "ghost"],
  ];
  return (
    <span className={styles.buttons}>
      {buttons.map(([decision, variant]) => (
        <ResultForm key={decision} action={decide} says={copy.refused} atTop={["gone"]}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="guest" value={place.guest} />
          <input type="hidden" name="event" value={place.event} />
          <input type="hidden" name="decision" value={decision} />
          <SubmitButton variant={variant}>{copy.decide[decision]}</SubmitButton>
          <Refusal />
        </ResultForm>
      ))}
    </span>
  );
}

/** What someone asks for, in a word or two, and when they applied: a line under their name in the queue. */
function asksFor(person: WaitingPerson): string {
  return copy.queueLine(person.places.length, person.bed, staffDate(person.since));
}

/**
 * Everyone in the queue, a link each to them on the review, the one on show
 * marked: a list beside them where the page is wide; on a phone, a line of
 * where they are in it, which opens the list.
 */
function Queue({ slug, review }: { slug: string; review: Review }) {
  const list = (
    <ul className={styles.queue}>
      {review.queue.map((one) => (
        <li key={one.key}>
          <StaffLink
            className={styles.queued}
            href={reviewHref(slug, one.key)}
            aria-current={one.key === review.person!.key ? "page" : undefined}
          >
            <strong>{one.name}</strong>
            <Muted>{asksFor(one)}</Muted>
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
function Steps({ slug, review }: { slug: string; review: Review }) {
  if (!review.previous || !review.next) return null;
  return (
    <span className={styles.steps}>
      <StaffLink
        className={STEP}
        href={reviewHref(slug, review.previous.key)}
        aria-label={copy.previous(review.previous.name)}
      >
        ‹
      </StaffLink>
      <StaffLink className={STEP} href={reviewHref(slug, review.next.key)} aria-label={copy.next(review.next.name)}>
        ›
      </StaffLink>
    </span>
  );
}

/** The look of the arrows: small quiet buttons. */
const STEP = buttonClass({ variant: "ghost", size: "small", fit: true });

/**
 * A conference's review of places, one person at a time: the queue at the
 * left (Queue); at the right their band, their name leading to their
 * supporter page where they have one, with the arrows through the queue,
 * and as its facts when they applied and what they've done with us, as
 * their supporter page says it; then a card of what they ask for, a row
 * each, its buttons at its right: each place, with Approve and Decline, and
 * their bed, its buttons there but disabled, as beds are decided later; and
 * a card of their answers to the conference's form, or that they registered
 * on Luma without it. Deciding their last place brings the next one up.
 * With nobody waiting, it says so.
 */
export default function PlaceReview({
  slug,
  review,
  decide,
}: {
  slug: string;
  /** The review, or null for staff who don't see supporters, who are told it's kept from them. */
  review: Review | null;
  decide: DecidePlace;
}) {
  if (!review)
    return (
      <>
        <PageHead>{copy.title}</PageHead>
        <Withheld>{copy.withheld}</Withheld>
      </>
    );
  const { person } = review;
  if (!person)
    return (
      <>
        <PageHead>{copy.title}</PageHead>
        <Empty>{copy.none}</Empty>
      </>
    );
  const active = staffDateSpan(person.firstSeen, person.lastActive);
  return (
    <Grid>
      <Column span={2}>
        <Queue slug={slug} review={review} />
      </Column>
      <Column span={4}>
        <Band
          title={
            person.supporter === null ? (
              person.name
            ) : (
              <StaffLink href={`/staff/supporters/${person.supporter}`}>{person.name}</StaffLink>
            )
          }
          corner={<Steps slug={slug} review={review} />}
        >
          <BandFact label={copy.applied}>{staffDate(person.since)}</BandFact>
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
                second={copy.place(staffTime(place.startAt))}
                end={<Decide slug={slug} place={place} decide={decide} />}
              >
                {place.eventName}
              </Row>
            ))}
            {person.bed && (
              <Row
                second={copy.bedLater}
                end={
                  <span className={styles.buttons}>
                    <Button variant="primary" disabled>
                      {copy.decide.approved}
                    </Button>
                    <Button variant="ghost" disabled>
                      {copy.decide.declined}
                    </Button>
                  </span>
                }
              >
                {copy.bed}
              </Row>
            )}
          </Rows>
        </Card>
        <Card title={copy.answersTitle}>
          {!person.signedUp ? (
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
      </Column>
    </Grid>
  );
}

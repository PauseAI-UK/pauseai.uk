import { Fragment } from "react";
import { Button } from "@/components/ui/Button";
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
import Empty from "../ui/Empty";
import Grid, { Card, Column } from "../ui/Grid";
import Rows, { Row } from "../ui/Rows";
import PageHead from "../ui/PageHead";
import { Refusal, ResultForm } from "../ui/ResultForm";
import StaffLink from "../ui/StaffLink";
import { conferencesCopy } from "./copy";
import styles from "./PlaceReview.module.css";

const copy = conferencesCopy.review;
const supporter = supportersCopy.supporters.detail;

/** What Approve and Decline send. */
export type DecidePlace = (form: FormData) => Promise<FormResult<"gone" | "luma">>;

/**
 * What someone has done with us, a line each, those that are so: the events
 * they registered for, the letters they wrote, that they're a member, when
 * they've been active, as their supporter page says it, and how they first
 * came, and the notes staff have written on them; or that they're new.
 */
export function historyLines(person: WaitingPerson): string[] {
  const active = staffDateSpan(person.firstSeen, person.lastActive);
  const came = person.firstSource && supporter.firstCame[person.firstSource];
  const lines = [
    person.events > 0 && copy.registered(person.events),
    person.letters > 0 && copy.wrote(person.letters),
    person.member && copy.member,
    active && [`${supporter.active} ${active}`, came].filter(Boolean).join(", "),
    person.notes > 0 && copy.notes(person.notes),
  ].filter((line): line is string => typeof line === "string");
  return lines.length > 0 ? lines : [copy.newToUs];
}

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

/**
 * A conference's review of places, one person at a time: its head, with
 * where they are in the queue; a card of them,
 * their name leading to their supporter page where they have one, a row
 * for each thing they ask for, its buttons at its right: each place, with
 * Approve and Decline, and their bed, its buttons there but disabled, as
 * beds are decided later; under it a card of their answers to the conference's form, or that they
 * registered on Luma without it; beside it what they've done with us, and
 * the way on to whoever's next. Deciding their last place brings the next
 * one up. With nobody waiting, it says so.
 */
export default function PlaceReview({ slug, review, decide }: { slug: string; review: Review; decide: DecidePlace }) {
  const { person, next } = review;
  if (!person)
    return (
      <>
        <PageHead>{copy.title}</PageHead>
        <Empty>{copy.none}</Empty>
      </>
    );
  return (
    <>
      <PageHead facts={[copy.position(review.position, review.total)]}>{copy.title}</PageHead>
      <Grid>
        <Column span={4}>
          <Card
            title={
              person.supporter === null ? (
                person.name
              ) : (
                <StaffLink href={`/staff/supporters/${person.supporter}`}>{person.name}</StaffLink>
              )
            }
            action={<Muted>{copy.asked(staffDate(person.since))}</Muted>}
          >
            <Rows label={copy.requests}>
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
        <Column span={2}>
          <Card look="aside" title={copy.history}>
            <ul className={styles.history}>
              {historyLines(person).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {person.supporter !== null && (
              <StaffLink href={`/staff/supporters/${person.supporter}`}>{copy.supporterPage}</StaffLink>
            )}
          </Card>
          {next && (
            <Card look="aside" title={copy.next}>
              <StaffLink href={reviewHref(slug, next.key)}>{next.name}</StaffLink>
            </Card>
          )}
        </Column>
      </Grid>
    </>
  );
}

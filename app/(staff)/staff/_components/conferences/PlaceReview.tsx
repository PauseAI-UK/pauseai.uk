import { Fragment } from "react";
import { Button } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Muted } from "@/components/ui/Text";
import type { FormResult } from "@/lib/form-result";
import { staffDate } from "@/lib/staff-time";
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
import PageHead from "../ui/PageHead";
import { Refusal, ResultForm } from "../ui/ResultForm";
import StaffLink from "../ui/StaffLink";
import { conferencesCopy } from "./copy";
import styles from "./PlaceReview.module.css";

const copy = conferencesCopy.review;
const counted = supportersCopy.supporters.detail;

/** What Approve and Decline send. */
export type DecidePlace = (form: FormData) => Promise<FormResult<"gone" | "luma">>;

/**
 * What someone has done with us, as the supporters list counts it: their
 * events and letters, those they have, or that they're new.
 */
export function historyLine(person: Pick<WaitingPerson, "events" | "letters">): string {
  const done = [
    person.events > 0 && `${person.events} ${counted.eventsCounted(person.events)}`,
    person.letters > 0 && `${person.letters} ${counted.lettersCounted(person.letters)}`,
  ].filter((part) => part !== false);
  return done.length > 0 ? done.join(", ") : copy.newToUs;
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
 * their name leading to their supporter page where they have one, each
 * place they wait for with Approve and Decline, their bed, its buttons
 * there but disabled, as beds are decided later, and their answers to the conference's form, or that they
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
        <Card
          span={4}
          title={
            person.supporter === null ? (
              person.name
            ) : (
              <StaffLink href={`/staff/supporters/${person.supporter}`}>{person.name}</StaffLink>
            )
          }
          action={<Muted>{copy.asked(staffDate(person.since))}</Muted>}
        >
          <ul className={styles.requests}>
            {person.places.map((place) => (
              <li key={place.guest} className={styles.request}>
                <span>{copy.place(place.eventName)}</span>
                <Decide slug={slug} place={place} decide={decide} />
              </li>
            ))}
            {person.bed && (
              <li className={styles.request}>
                <span>{copy.bed}</span>
                <span className={styles.buttons}>
                  <Muted>{copy.bedLater}</Muted>
                  <Button variant="primary" disabled>
                    {copy.decide.approved}
                  </Button>
                  <Button variant="ghost" disabled>
                    {copy.decide.declined}
                  </Button>
                </span>
              </li>
            )}
          </ul>
          {person.signedUp ? (
            person.answers.length > 0 && (
              <dl className={styles.answers}>
                {person.answers.map((answer) => (
                  <Fragment key={answer.question}>
                    <dt>{answer.question}</dt>
                    <dd>{answer.answer}</dd>
                  </Fragment>
                ))}
              </dl>
            )
          ) : (
            <Muted>{copy.onLumaOnly}</Muted>
          )}
        </Card>
        <Column span={2}>
          <Card look="aside" title={copy.history}>
            <p className={styles.line}>{historyLine(person)}</p>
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

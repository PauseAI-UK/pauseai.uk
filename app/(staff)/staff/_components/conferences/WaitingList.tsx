import { Fragment } from "react";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Muted } from "@/components/ui/Text";
import type { FormResult } from "@/lib/form-result";
import { staffDate } from "@/lib/staff-time";
import type { PlaceDecision, WaitingPerson, WaitingPlace } from "@/lib/conferences/waiting";
import { supportersCopy } from "@/lib/supporters/copy";
import details from "../ui/Details.module.css";
import Empty from "../ui/Empty";
import Rows, { FoldRow } from "../ui/Rows";
import { Refusal, ResultForm } from "../ui/ResultForm";
import StaffLink from "../ui/StaffLink";
import { conferencesCopy } from "./copy";
import styles from "./WaitingList.module.css";

const copy = conferencesCopy.conference.waiting;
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
          <SubmitButton variant={variant} size="small">
            {copy.decide[decision]}
          </SubmitButton>
          <Refusal />
        </ResultForm>
      ))}
    </span>
  );
}

/**
 * One person, a row, open: their name, leading to their supporter page
 * where they have one, what they've done with us under it, and when they
 * first asked at its right; opened, each place they wait for with Approve
 * and Decline, their bed, which waits with no buttons, and their answers
 * to the conference's form, or that they registered on Luma without it.
 */
function Person({ slug, person, decide }: { slug: string; person: WaitingPerson; decide: DecidePlace }) {
  return (
    <FoldRow
      id={`waiting-${person.key}`}
      open
      title={
        person.supporter === null ? (
          person.name
        ) : (
          <StaffLink href={`/staff/supporters/${person.supporter}`}>{person.name}</StaffLink>
        )
      }
      second={historyLine(person)}
      end={staffDate(person.since)}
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
            <Muted>{copy.bedLater}</Muted>
          </li>
        )}
      </ul>
      {person.signedUp ? (
        person.answers.length > 0 && (
          <dl className={details.eventFields}>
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
    </FoldRow>
  );
}

/**
 * The people waiting for staff at conference `slug`, who asked first
 * first, each a row open on what they wait for (Person); or that nobody's
 * waiting.
 */
export default function WaitingList({
  slug,
  people,
  decide,
}: {
  slug: string;
  people: WaitingPerson[];
  decide: DecidePlace;
}) {
  if (people.length === 0) return <Empty>{copy.none}</Empty>;
  return (
    <Rows label={copy.title}>
      {people.map((person) => (
        <Person key={person.key} slug={slug} person={person} decide={decide} />
      ))}
    </Rows>
  );
}

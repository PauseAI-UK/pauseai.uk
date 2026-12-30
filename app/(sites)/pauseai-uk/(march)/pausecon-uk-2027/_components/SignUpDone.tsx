import { partWords } from "@/lib/marked";
import Link from "next/link";
import Tag, { type TagTone } from "@/components/ui/Tag";
import type { SignupDayStatus } from "@/lib/conferences/signups";
import { pauseConSignupCopy as copy } from "@/lib/content/pauseai-uk/pausecon-signup";
import { m } from "../../../../_components/classes";
import DateBlock from "./DateBlock";
import DonateRow from "./DonateRow";
import { byDate } from "./days";
import type { PauseConSignedUp } from "./SignUpForm";
import styles from "./pausecon.module.css";

/** What can become of a day, in the order the notes under the days say them, each with its tag's colour. */
const STATUSES: { status: SignupDayStatus; tone: TagTone }[] = [
  { status: "registered", tone: "green" },
  { status: "pending", tone: "amber" },
  { status: "retrying", tone: "amber" },
  { status: "not-registered", tone: "red" },
];
const TONES = Object.fromEntries(STATUSES.map(({ status, tone }) => [status, tone])) as Record<
  SignupDayStatus,
  TagTone
>;

/**
 * What the form's page shows once a sign-up is taken, in the form's place:
 * a large tick beside the thanks, as the first thing the eye lands on, then
 * the events they chose, set out as the form's timetable is, each with what
 * became of it in a tag at its end, and a link to Luma's page for one Luma
 * declined them for, rather than one the site will try again. Under them, a note for each thing that happened, said once
 * however many events it happened to. Someone signed up for the march has
 * it last, as registered. With `write`, the lobby's campaign,
 * its form filled in, for someone coming to the lobby who lives in the UK, a
 * card under it asks them to write to their MP now, with a button there,
 * headed as the first is but with a ring where its tick is, as it's still to
 * do. Someone who asked for a bed gets a card under those, with a ring too,
 * as nothing is decided yet: that we have the request, and the donation we
 * suggest, with its button (DonateRow).
 */
export default function SignUpDone({ result, write }: { result: PauseConSignedUp; write?: string }) {
  // What became of each row, the march's among them, for the notes under them.
  const said = new Set<SignupDayStatus>([
    ...result.days.map(({ status }) => status),
    ...(result.march ? (["registered"] as const) : []),
  ]);
  return (
    <div className={styles.doneCards}>
      <div className={m("signup")}>
        <div className={styles.doneHead}>
          <span className={styles.doneTick} aria-hidden="true" />
          <h2 className={styles.doneTitle}>{copy.done.title}</h2>
        </div>

        <div className={styles.dates}>
          {byDate(result.days, ({ day }) => day).map(({ when, items }) => (
            <div key={when} className={styles.date} role="group" aria-label={when}>
              <DateBlock when={when} />
              <ul className={`${styles.dateEvents} ${styles.doneEvents}`}>
                {items.map(({ day, status, url }) => (
                  <li key={day} className={styles.doneDay}>
                    <span className={styles.dayWords}>
                      <span className={styles.dayName}>{copy.events.day[day].name}</span>
                      <span className={styles.dayWhat}>{copy.events.day[day].times}</span>
                    </span>
                    <span className={styles.doneStatus}>
                      <Tag tone={TONES[status]}>{copy.done.status[status]}</Tag>
                      {status === "not-registered" && (
                        <a className={m("text-link")} href={url} target="_blank" rel="noreferrer">
                          {copy.done.onLuma}
                        </a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {result.march && (
            <div className={styles.date} role="group" aria-label={copy.done.march.when}>
              <DateBlock when={copy.done.march.when} />
              <ul className={`${styles.dateEvents} ${styles.doneEvents}`}>
                <li className={styles.doneDay}>
                  <span className={styles.dayWords}>
                    <span className={styles.dayName}>{partWords(copy.march.question, "march")}</span>
                    <span className={styles.dayWhat}>{copy.done.march.times}</span>
                  </span>
                  <span className={styles.doneStatus}>
                    <Tag tone={TONES.registered}>{copy.done.status.registered}</Tag>
                  </span>
                </li>
              </ul>
            </div>
          )}
        </div>

        <div className={styles.doneNotes}>
          {STATUSES.filter(({ status }) => said.has(status)).map(({ status }) => (
            <p key={status}>{copy.done.day[status]}</p>
          ))}
        </div>
      </div>

      {write && (
        <div className={m("signup")}>
          <div className={styles.doneHead}>
            <span className={styles.doneRing} aria-hidden="true" />
            <h2 className={styles.doneTitle}>{copy.done.write.title}</h2>
          </div>
          <p>{copy.done.write.body}</p>
          <p>
            <Link className={m("btn")} href={write}>
              {copy.done.write.button}
            </Link>
          </p>
        </div>
      )}

      {result.bed && (
        <div className={m("signup")}>
          <div className={styles.doneHead}>
            <span className={styles.doneRing} aria-hidden="true" />
            <h2 className={styles.doneTitle}>{copy.done.bedTitle}</h2>
          </div>
          <p>{copy.done.bed}</p>
          <div className={styles.doneDonation}>
            <DonateRow body={copy.done.donation} button={copy.done.donate} />
          </div>
        </div>
      )}
    </div>
  );
}

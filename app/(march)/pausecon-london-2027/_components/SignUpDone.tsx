import Link from "next/link";
import { PAUSECON_PATH } from "@/lib/conferences/pausecon-london-2027";
import { ONE_OFF_URL } from "@/lib/content/donate";
import { pauseConDayLine, pauseConSignupCopy as copy } from "@/lib/content/pausecon-signup";
import { m } from "../../_components/classes";
import type { PauseConSignedUp } from "./SignUpForm";
import styles from "./pausecon.module.css";

/**
 * What the form's page shows once a sign-up is taken, in the form's place:
 * a line for each day they ticked, saying whether they're registered, with
 * a link to Luma's page for a day Luma didn't take; then, for someone who
 * asked for a bed, that we have the request, and the donation we suggest.
 */
export default function SignUpDone({ result }: { result: PauseConSignedUp }) {
  return (
    <div className={m("signup")}>
      <h2 className={m("subheading")}>{copy.done.title}</h2>

      <ul className={styles.days}>
        {result.days.map(({ day, status, url }) => (
          <li key={day} className={styles.dayLine} data-status={status}>
            <strong>{pauseConDayLine(day)}</strong>
            <span>
              {copy.done.day[status]}{" "}
              {status === "not-registered" && (
                <a className={m("text-link")} href={url} target="_blank" rel="noreferrer">
                  {copy.done.onLuma}
                </a>
              )}
            </span>
          </li>
        ))}
      </ul>

      {result.bed && (
        <div className={styles.more}>
          <p>{copy.done.bed}</p>
          <p className={m("hint")}>{copy.done.donation}</p>
          <p>
            <a className={m("btn btn-light")} href={ONE_OFF_URL} target="_blank" rel="noreferrer">
              {copy.done.donate}
            </a>
          </p>
        </div>
      )}

      {result.waiting && <p className={m("hint")}>{copy.done.emailed}</p>}

      <p>
        <Link className={m("text-link")} href={PAUSECON_PATH}>
          {copy.done.back}
        </Link>
      </p>
    </div>
  );
}

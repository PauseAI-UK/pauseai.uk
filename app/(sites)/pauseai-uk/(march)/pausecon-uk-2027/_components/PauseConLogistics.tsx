import Link from "next/link";
import { MARCH_PATH } from "@/lib/content/pauseai-uk/redirect-addresses";
import { m } from "../../../../_components/classes";
import SignUpButton from "./SignUpButton";
import styles from "./pausecon.module.css";

/** The logistics: a row for each of its nine pieces, its name at the left and its words at the right, as the programme's days are. */
export default function PauseConLogistics() {
  return (
    <section className={m("band band-white")} aria-labelledby="logistics-title">
      <div className={`container ${m("stack-loose")}`}>
        <h2 className={m("heading")} id="logistics-title">
          Logistics
        </h2>
        <dl className={`${styles.rows} ${m("prose")}`}>
          <div className={styles.row}>
            <dt className={m("subheading")}>Dates</dt>
            <dd>
              <strong>Saturday 27 February to Tuesday 2 March 2027</strong>. Daytime sessions start at{" "}
              <strong>10am</strong>, and the lobby runs from <strong>11am to 5pm</strong>. We’ll register you on Luma
              for each day you choose, and each Luma event page will have the full times.
            </dd>
          </div>
          <div className={styles.row}>
            <dt className={m("subheading")}>Location</dt>
            <dd>London.</dd>
          </div>
          <div className={styles.row}>
            <dt className={m("subheading")}>Accommodation</dt>
            <dd>
              PauseAI UK will cover accommodation for <strong>up to 150 people</strong> travelling in from outside
              London, for the nights of <strong>Friday 26 February to Monday 1 March</strong>, with a very limited
              number of places on Tuesday 2 March for those who can’t get home after the lobby. If you ask for
              accommodation, we’ll ask a few extra questions, and if we can offer you a place, we’ll email you a second
              form for the details.
            </dd>
          </div>
          <div className={styles.row}>
            <dt className={m("subheading")}>Cost</dt>
            <dd>
              PauseCon is <strong>free to attend</strong>. If we provide your accommodation, there’s a suggested
              donation of <strong>£100 per person</strong>, but any amount helps, and it won’t affect your place.
            </dd>
          </div>
          <div className={styles.row}>
            <dt className={m("subheading")}>Food</dt>
            <dd>We may not be providing food this year, so please be prepared to bring or buy your own.</dd>
          </div>
          <div className={styles.row}>
            <dt className={m("subheading")}>Travel</dt>
            <dd>Please arrange your own travel to London.</dd>
          </div>
          <div className={styles.row}>
            <dt className={m("subheading")}>Access</dt>
            <dd>Tell us about any access needs when you sign up and we’ll do our best to meet them.</dd>
          </div>
          <div className={styles.row}>
            <dt className={m("subheading")}>Photography</dt>
            <dd>
              PauseCon will be photographed and filmed throughout, and we can’t leave individuals out of photos. Photos
              and footage may be used on PauseAI’s website and in other media.
            </dd>
          </div>
          <div className={styles.row}>
            <dt className={m("subheading")}>Code of conduct</dt>
            <dd>
              Everyone taking part agrees to follow the PauseAI{" "}
              <a
                className={m("text-link")}
                href="https://pauseai.info/code-of-conduct"
                target="_blank"
                rel="noreferrer"
              >
                code of conduct
              </a>
              .
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

/** How to sign up, on the darker cream: what happens, who the limited places are for, when sign-ups close, and the button. */
export function PauseConHowTo() {
  return (
    <section className={m("band band-deep")} aria-labelledby="how-title">
      <div className={`container ${m("split")}`}>
        <h2 className={m("heading")} id="how-title">
          How to sign up
        </h2>
        <div className={m("stack prose")}>
          <p>
            Fill in the form and choose the sessions you’d like to come to. Luma will email you a confirmation for each
            one. For the evening panel, we’ll email you when we’ve approved your place.
          </p>
          <p>
            Places at the evening panel and in our accommodation are limited. Applicants need to be{" "}
            <strong>18 or over</strong>. To make sure they go to committed volunteers, applicants need to answer a few
            extra questions. We also ask them to sign up for the{" "}
            <Link className={m("text-link")} href={MARCH_PATH} target="_blank">
              PauseAI march on Saturday 10 April 2027
            </Link>
            , unless they can’t be in London that day.
          </p>
          <p>
            Sign-ups close on <strong>Friday 12 February 2027</strong>.
          </p>
          <div>
            <SignUpButton />
          </div>
        </div>
      </div>
    </section>
  );
}

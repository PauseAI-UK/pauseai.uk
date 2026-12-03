import Link from "next/link";
import { MARCH_PATH } from "@/lib/content/redirect-addresses";
import { m } from "../../_components/classes";
import SignUpButton from "./SignUpButton";
import styles from "./pausecon.module.css";

/** The logistics: nine pieces, two across, beside their heading. */
export default function PauseConLogistics() {
  return (
    <section className={m("band band-white")} aria-labelledby="logistics-title">
      <div className={`container ${m("split")}`}>
        <h2 className={m("heading")} id="logistics-title">
          Logistics
        </h2>
        <div className={`${styles.itemsTwo} ${m("prose")}`}>
          <div className={styles.item}>
            <h3 className={m("subheading")}>Dates</h3>
            <p>
              <strong>Saturday 27 February to Tuesday 2 March 2027</strong>. Daytime sessions start at{" "}
              <strong>10am</strong>, and the lobby runs from <strong>11am to 5pm</strong>. We’ll register you on Luma
              for each day you choose, and each Luma event page will have the full times.
            </p>
          </div>
          <div className={styles.item}>
            <h3 className={m("subheading")}>Location</h3>
            <p>London.</p>
          </div>
          <div className={styles.item}>
            <h3 className={m("subheading")}>Accommodation</h3>
            <p>
              PauseAI UK will cover accommodation for <strong>up to 150 people</strong> travelling in from outside
              London, for the nights of <strong>Friday 26 February to Monday 1 March</strong>, with a very limited
              number of places on Tuesday 2 March for those who can’t get home after the lobby. If you ask for
              accommodation, we’ll ask a few extra questions, and if we can offer you a place, we’ll email you a second
              form for the details.
            </p>
          </div>
          <div className={styles.item}>
            <h3 className={m("subheading")}>Cost</h3>
            <p>
              PauseCon is <strong>free to attend</strong>. If we provide your accommodation, there’s a suggested
              donation of <strong>£100 per person</strong>, but any amount helps, and it won’t affect your place.
            </p>
          </div>
          <div className={styles.item}>
            <h3 className={m("subheading")}>Food</h3>
            <p>We may not be providing food this year, so please be prepared to bring or buy your own.</p>
          </div>
          <div className={styles.item}>
            <h3 className={m("subheading")}>Travel</h3>
            <p>Please arrange your own travel to London.</p>
          </div>
          <div className={styles.item}>
            <h3 className={m("subheading")}>Access</h3>
            <p>Tell us about any access needs when you sign up and we’ll do our best to meet them.</p>
          </div>
          <div className={styles.item}>
            <h3 className={m("subheading")}>Photography</h3>
            <p>
              PauseCon will be photographed and filmed throughout, and we can’t leave individuals out of photos. Photos
              and footage may be used on PauseAI’s website and in other media.
            </p>
          </div>
          <div className={styles.item}>
            <h3 className={m("subheading")}>Code of conduct</h3>
            <p>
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
            </p>
          </div>
        </div>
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
            ⁂ Fill in the form and tick the days you’d like to come to. Luma will email you a confirmation for each day
            you ticked. For the evening panel, it comes once we’ve approved your place.
          </p>
          <p>
            Places at the evening panel and in our accommodation are limited. To make sure they go to committed
            volunteers, applicants need to be <strong>18 or over</strong>, answer a few extra questions and sign up to
            the{" "}
            <Link className={m("text-link")} href={MARCH_PATH}>
              PauseAI march on Saturday 10 April 2027
            </Link>
            .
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

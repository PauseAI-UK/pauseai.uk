import Image from "next/image";
import { m } from "../../../../_components/classes";
import styles from "./pausecon.module.css";

/** What PauseCon is, and who it's for: each a band, its heading at the left and its words at the right. */
export default function PauseConAbout() {
  return (
    <>
      <section className={m("band")} aria-labelledby="what-title">
        <div className={`container ${m("split")}`}>
          <h2 className={m("heading")} id="what-title">
            What is PauseCon?
          </h2>
          <div className={m("stack prose")}>
            <p>
              PauseCon is PauseAI UK’s flagship training event: a gathering for volunteers who want to take real action
              on one of the most urgent issues of our time, making sure that AI development does not outpace humanity’s
              ability to remain in control.
            </p>
            <p>
              PauseCon UK 2027 will consist of <strong>five events over four days</strong> in London. It opens with a
              day of training and canvassing, followed by two days of talks and workshops, a special guest panel and a
              poster competition. It ends on <strong>Tuesday 2 March</strong> with a mass lobby of Parliament, with a
              target of <strong>1,000 people</strong>.
            </p>
            <p>UK 2027 will be the fourth PauseCon.</p>
          </div>
        </div>
      </section>

      <section className={m("band band-white")} aria-labelledby="who-title">
        <div className={`container ${m("split")}`}>
          <h2 className={m("heading")} id="who-title">
            Who is PauseCon for?
          </h2>
          <div className={m("stack prose")}>
            <p>
              If you are concerned about the catastrophic risks posed by AI and want to empower yourself and others to
              organise effectively and peacefully as citizens, PauseCon is for you. We are looking for people who are
              willing and able to commit their time as volunteers.
            </p>
            <p>
              We’ll give you all the training and information you need to make an impact in your community, and
              contribute to tangible political change. All we ask is that you’re willing to give some of your time, to
              help humanity remain in control. Come for one day or all four - each day covers something different.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

/** A photo over one of the pieces, of an earlier PauseCon or of a street stall: it pictures the heading under it, which says what it is. */
function ExpectPhoto({ photo }: { photo: string }) {
  return (
    <Image
      className={styles.itemPhoto}
      src={`/images/pauseai-uk/pausecon/${photo}.jpg`}
      alt=""
      width={1200}
      height={800}
      sizes="(max-width: 899px) 100vw, 360px"
    />
  );
}

/** What to expect: six pieces, three across, each a photo over a small heading and a paragraph. */
export function PauseConExpect() {
  return (
    <section className={m("band")} aria-labelledby="expect-title">
      <div className={`container ${m("stack-loose")}`}>
        <h2 className={m("heading")} id="expect-title">
          What to expect
        </h2>
        <div className={`${styles.items} ${m("prose")}`}>
          <div className={styles.item}>
            <ExpectPhoto photo="canvassing-at-a-street-stall" />
            <h3 className={m("subheading")}>Hands-on training</h3>
            <p>
              Our flyering and canvassing training comes from first-hand experience of what actually gets people on
              board with PauseAI’s mission. Our street stalls, run across several London locations with many teams out
              on the same day, helped bring in <strong>1,976 sign-ups</strong> for our march on 21 November 2026. Learn
              how we did it, then put it into practice canvassing across London.
            </p>
          </div>
          <div className={styles.item}>
            <ExpectPhoto photo="brussels-2026-sign-making" />
            <h3 className={m("subheading")}>Strategy workshops</h3>
            <p>
              Take part in exercises and discussions to learn from PauseAI and from your peers. Workshops will focus on
              communicating catastrophic risk to lawmakers and the wider public, building and sustaining local groups
              and chapters, coalition strategy and campaign planning.
            </p>
          </div>
          <div className={styles.item}>
            <ExpectPhoto photo="brussels-2026-speaker" />
            <h3 className={m("subheading")}>High-level talks</h3>
            <p>
              Hear from experts in the AI safety field about technology and policy. This is your chance to learn from
              those at the forefront of AI safety.
            </p>
          </div>
          <div className={styles.item}>
            <ExpectPhoto photo="london-2026-panel-in-parliament" />
            <h3 className={m("subheading")}>Special Guest Panel</h3>
            <p>
              The centrepiece of this year’s PauseCon: special guests speaking in front of an audience of{" "}
              <strong>up to 500</strong>.
            </p>
          </div>
          <div className={styles.item}>
            <ExpectPhoto photo="london-2025-courtyard" />
            <h3 className={m("subheading")}>Community and networking</h3>
            <p>
              Connect with the other volunteers, organisers, and concerned citizens who are at the heart of the PauseAI
              movement.
            </p>
          </div>
          <div className={styles.item}>
            <ExpectPhoto photo="london-2026-parliament-chandeliers" />
            <h3 className={m("subheading")}>Lobbying Parliament</h3>
            <p>
              We hope <strong>Tuesday 2 March</strong> will be the largest Parliament lobby for AI safety ever, with a
              target of <strong>1,000 people</strong> meeting their MPs and asking them to back a pause.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

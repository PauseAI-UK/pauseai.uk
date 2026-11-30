import Tag, { type TagTone } from "@/components/ui/Tag";
import { Muted } from "@/components/ui/Text";
import { askAnswersHref, ASK_STATUSES, askHref, INVITED } from "@/lib/asks/asks";
import { askGroups, askPeriod } from "@/lib/asks/ask-groups";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import type { AskWithCounts } from "@/lib/asks/records.server";
import { askedLine } from "./AskLine";
import AskKindIcon from "./AskKindIcon";
import IconText from "../ui/IconText";
import AskWays from "./AskWays";
import Empty from "../ui/Empty";
import Grid, { spanClass } from "../ui/Grid";
import Strip from "../ui/Strip";
import StaffLink from "../ui/StaffLink";
import styles from "./AsksList.module.css";
import pickedStyles from "@/components/ui/Picked.module.css";
import { asksCopy, standingWord } from "@/lib/asks/copy";

const copy = asksCopy.asks;

/** Each answer's colour: green for a yes, red for a no, amber for any other. */
export const ANSWER_TONES: Record<string, TagTone | undefined> = {
  signed: "green",
  going: "green",
  other: "amber",
  declined: "red",
};

/** The answers an ask's kind allows that some politicians gave. */
const answersOf = (ask: AskWithCounts) => ASK_STATUSES[ask.kind].filter((status) => ask.counts[status]);

/** How many politicians gave any answer. */
export const answeredOf = (ask: AskWithCounts) => Object.values(ask.counts).reduce((total: number, n) => total + n!, 0);

/** How far an ask has gone: who was written to, in how many letters, and who replied. */
export function askCounts(ask: AskWithCounts) {
  const letters = ask.ways.reduce((total, way) => total + way.letters, 0);
  return [
    { key: "writtenTo", n: ask.writtenTo, label: copy.page.writtenTo },
    { key: "letters", n: letters, label: copy.page.lettersWord(letters) },
    { key: "replied", n: ask.replied, label: copy.page.replied },
  ];
}

const lowercase = (words: string) => words.toLocaleLowerCase("en-GB");

/** An answer's name after its number, as a mailing's counts are: "12 signed". */
const answerWords = (status: string) => lowercase(staffVocabulary.statuses[status]!);

/**
 * An ask's lozenges: those asked who haven't answered, then how many gave
 * each answer its kind allows, in the order of its page's columns; each its
 * number first, as a mailing's counts are, and leading to those who gave it
 * on the politicians list.
 */
function Answers({ ask }: { ask: AskWithCounts }) {
  if (answersOf(ask).length === 0 && !ask.invited)
    return (
      <span className={styles.nothing}>
        <Muted>{copy.noAnswers}</Muted>
      </span>
    );
  // Out of office too, as its counts are.
  const href = (answer: string) => askAnswersHref(ask.slug, answer, true);
  return (
    <div className={styles.answers}>
      {ask.invited > 0 && (
        <StaffLink href={href(INVITED)} className={`${styles.answer} ${styles.invited}`}>
          {ask.invited.toLocaleString("en-GB")} {lowercase(standingWord(INVITED, ask.kind))}
        </StaffLink>
      )}
      {answersOf(ask).map((status) => (
        <StaffLink key={status} href={href(status)} className={styles.answer}>
          <Tag tone={ANSWER_TONES[status]}>
            {ask.counts[status]!.toLocaleString("en-GB")} {answerWords(status)}
          </Tag>
        </StaffLink>
      ))}
    </div>
  );
}

/** How far an ask has gone, as a sentence after a dot, as a mailing's row says where it stands. */
function AskStanding({ ask }: { ask: AskWithCounts }) {
  return (
    <span className={styles.sentence}>
      <i className={styles.dot} aria-hidden="true" />
      {askCounts(ask)
        .map((count) => `${count.n.toLocaleString("en-GB")} ${count.label}`)
        .join(" · ")}
    </span>
  );
}

/** One ask's row: what they were asked to do and when, its title and its answers; the campaigns and mailings that asked it; and how it stands. */
function AskRow({ ask, picked, Title }: { ask: AskWithCounts; picked: boolean; Title: "h2" | "h3" }) {
  return (
    <li
      id={ask.slug}
      className={picked ? `${styles.ask} ${pickedStyles.picked}` : styles.ask}
      aria-current={picked || undefined}
    >
      <div className={styles.what}>
        <span className={styles.asked}>{[askedLine(ask), askPeriod(ask)].filter(Boolean).join(" · ")}</span>
        {/* Its kind's picture before its title, as a broadcast's channel is before its; the line above says it in words. */}
        <Title className={styles.title}>
          <IconText tall icon={<AskKindIcon kind={ask.kind} size="1.25em" />}>
            <StaffLink href={askHref(ask.slug)}>{ask.title}</StaffLink>
          </IconText>
        </Title>
      </div>
      {ask.ways.length > 0 && (
        <div className={styles.how}>
          <AskWays ways={ask.ways} />
        </div>
      )}
      {/* How far it went, then its answers under it, as a mailing's row has its sentence over its counts. */}
      <div className={styles.standing}>
        <AskStanding ask={ask} />
        <Answers ask={ask} />
      </div>
    </li>
  );
}

/**
 * Every ask, as the list of mailings sets out its rows: events still to come,
 * then the rest under their months and years (askGroups). A row's ID is its
 * slug, so a link can lead to it, the one `picked` tinted; over them, `notice`,
 * how the last save or delete went.
 */
export default function AsksList({
  asks,
  now,
  notice = "",
  picked = "",
}: {
  asks: AskWithCounts[];
  /** What divides what's to come from what's gone, and which months have their own heading. */
  now: Date;
  notice?: string;
  picked?: string;
}) {
  return (
    <>
      {copy.notices[notice] && (
        <div className={styles.notice}>
          <Strip tone={["added", "saved", "deleted"].includes(notice) ? "green" : "amber"} announce>
            {copy.notices[notice]}
          </Strip>
        </div>
      )}
      {asks.length === 0 ? (
        <Empty>{copy.none}</Empty>
      ) : (
        <Grid>
          <div className={`${spanClass(6)} ${styles.groups}`}>
            {askGroups(asks, now).map((group) => (
              <section key={group.key} className={styles.group} aria-label={group.heading || undefined}>
                {group.heading && <h2>{group.heading}</h2>}
                <ol className={styles.list}>
                  {group.items.map((ask) => (
                    <AskRow key={ask.slug} ask={ask} picked={ask.slug === picked} Title={group.heading ? "h3" : "h2"} />
                  ))}
                </ol>
              </section>
            ))}
          </div>
        </Grid>
      )}
    </>
  );
}

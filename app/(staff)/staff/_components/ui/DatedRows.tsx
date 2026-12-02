import type { ReactNode } from "react";
import Grid, { spanClass } from "./Grid";
import IconText from "./IconText";
import StaffLink from "./StaffLink";
import styles from "./DatedRows.module.css";

// The list of a month-list page (docs/style-guide.md, "Kinds of page"):
// things we made, a row each, under headings. Each list says what its rows
// hold; these lay them out, so every such list's dates, titles and
// standings are in the same places.

/** The colour of a sentence's dot: red for something wrong, blue for going out or waiting, green for ready to go, grey for normal. */
export type SentenceTone = "red" | "blue" | "green" | "grey";

/** The list, as wide as the grid, not the window: its groups (RowGroup). */
export default function DatedRows({ children }: { children: ReactNode }) {
  // On the grid, all of its row, so the page is no wider than the grid's six columns.
  return (
    <Grid>
      <div className={spanClass(6)}>{children}</div>
    </Grid>
  );
}

/**
 * A group of rows (DatedRow), under `heading`, which names it for a screen
 * reader by `id`; with no heading, the rows alone, such as those not yet
 * begun, before the months.
 */
export function RowGroup({ id, heading, children }: { id?: string; heading?: string; children: ReactNode }) {
  const rows = <ul className={styles.rows}>{children}</ul>;
  if (!heading) return rows;
  return (
    <section aria-labelledby={id} className={styles.group}>
      <h2 id={id}>{heading}</h2>
      {rows}
    </section>
  );
}

/**
 * One row: `when`, at its left; then the thing, its title (RowTitle) over
 * a line about it; and at its right `standing`, how it stands, a sentence
 * (StandingSentence) over its counts.
 */
export function DatedRow({ when, standing, children }: { when: ReactNode; standing: ReactNode; children: ReactNode }) {
  return (
    <li className={styles.row}>
      <span className={styles.when}>{when}</span>
      <span className={styles.what}>{children}</span>
      <span className={styles.standing}>
        <span className={styles.stands}>{standing}</span>
      </span>
    </li>
  );
}

/**
 * A row's title, leading to its page: after `mark`, a picture of what kind
 * it is, where the list has one, as an icon is before words (IconText);
 * and before `after`, a small mark with something to say of it.
 */
export function RowTitle({
  href,
  mark,
  after,
  children,
}: {
  href: string;
  mark?: ReactNode;
  after?: ReactNode;
  children: ReactNode;
}) {
  const title = (
    <>
      <StaffLink href={href} className={styles.title}>
        {children}
      </StaffLink>
      {after && <> {after}</>}
    </>
  );
  return (
    <span className={styles.head}>
      {mark ? (
        <IconText tall icon={mark}>
          {title}
        </IconText>
      ) : (
        title
      )}
    </span>
  );
}

/**
 * Where a row's thing stands, as a sentence after a dot in its `tone`'s
 * colour; with no tone, the sentence alone, such as over a bar that says
 * it.
 */
export function StandingSentence({ tone, children }: { tone?: SentenceTone; children: ReactNode }) {
  return (
    <span className={styles.sentence}>
      {tone && <i className={styles.dot} data-tone={tone} aria-hidden="true" />}
      {children}
    </span>
  );
}

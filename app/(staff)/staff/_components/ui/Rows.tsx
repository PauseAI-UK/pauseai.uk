import type { ReactNode } from "react";
import fold from "./FoldArrow.module.css";
import styles from "./Rows.module.css";

/**
 * What goes in a card that lists things (docs/style-guide.md, "Staff
 * pages"): rows, each ruled from the next, their parts lined up from row
 * to row. `label` names the list for a screen reader, where the card's
 * title doesn't. `onPage`, for rows straight on the page, with no card
 * round them, as a job's log has: a rule over the first and under every one.
 */
export default function Rows({
  label,
  onPage = false,
  children,
}: {
  label?: string;
  onPage?: boolean;
  children: ReactNode;
}) {
  return (
    <ul className={onPage ? `${styles.rows} ${styles.onPage}` : styles.rows} aria-label={label}>
      {children}
    </ul>
  );
}

/**
 * One row: its main line (`children`), which names the thing and leads to
 * it; under it `second`, a quieter line of what else there is to say; and
 * at its right `end`, something of the row's own, such as a button or how
 * it stands. `lead` comes before them all, for a thing named by its day:
 * its date. `wideEnd`, for an end too wide to share a phone's width with
 * the words, such as a pair of buttons: there it goes under them.
 */
export function Row({
  lead,
  second,
  end,
  wideEnd = false,
  children,
}: {
  lead?: ReactNode;
  second?: ReactNode;
  end?: ReactNode;
  wideEnd?: boolean;
  children: ReactNode;
}) {
  return (
    <li className={styles.row}>
      {lead && <div className={styles.lead}>{lead}</div>}
      <div className={styles.words}>
        <div className={styles.main}>{children}</div>
        {second && <div className={styles.second}>{second}</div>}
      </div>
      {end && <div className={wideEnd ? `${styles.end} ${styles.wideEnd}` : styles.end}>{end}</div>}
    </li>
  );
}

/**
 * A row that folds open on what more there is (`children`): its main line,
 * `title`, which `id` names the row by, its `second` and its `end` are the
 * handle, an arrow before them that turns down while it's `open`. Opened,
 * `children` come under the words, as wide as the row; or, `half`, where
 * the page's grid has six columns (ui/Grid), half its width, as a thread
 * beside its history is, as for a chat to reply under.
 */
export function FoldRow({
  id,
  title,
  second,
  end,
  open,
  half = false,
  children,
}: {
  id: string;
  title: ReactNode;
  second?: ReactNode;
  end?: ReactNode;
  open?: boolean;
  half?: boolean;
  children: ReactNode;
}) {
  return (
    <li className={`${styles.row} ${styles.foldRow}`} aria-labelledby={id}>
      <details open={open}>
        <summary className={`${fold.handle} ${styles.foldLine}`}>
          <span className={styles.foldWords}>
            <span className={styles.main} id={id}>
              {title}
            </span>
            {second && <span className={styles.second}>{second}</span>}
          </span>
          {end && <span className={styles.foldEnd}>{end}</span>}
        </summary>
        <div className={half ? `${styles.opened} ${styles.half}` : styles.opened}>{children}</div>
      </details>
    </li>
  );
}

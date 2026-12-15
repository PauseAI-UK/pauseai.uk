import { letterState, type SkipReason } from "@/lib/letters/copy-states";
import { CopyStatus } from "./CopyStatus";
import styles from "./LetterStatus.module.css";
import { lettersCopy } from "./copy";

/**
 * Each status's and event's words, by any text: the callers' statuses are
 * read from rows as text, and one not here is shown as it's stored.
 */
const STATUS_WORDS: Partial<Record<string, string>> = lettersCopy.letters.status;

/** A letter's status, in words. */
export const statusOf = (status: string) => STATUS_WORDS[status] ?? status;

/**
 * Where a letter to a politician stands, as one tag (letterState), the same
 * in a mailing's or a campaign's list as on the letter's own page. `sentBy`
 * says what refused one that failed.
 */
export default function LetterStatus(letter: {
  status: string;
  skipReason?: SkipReason | null;
  answered: boolean;
  replied: boolean;
  toCheck?: boolean;
  autoReplied?: boolean;
  sentBy?: string | null;
}) {
  return (
    <span className={styles.tags}>
      <CopyStatus copyOf={letterState(letter)} />
    </span>
  );
}

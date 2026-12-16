"use client";

import { STAFF_WORDS_LOCALE } from "@/lib/staff-vocabulary";
import { ButtonAnchor } from "@/components/ui/Button";
import { Muted } from "@/components/ui/Text";
import { useLeaving } from "@/components/ui/useLeaving";
import { useOrganisation } from "@/components/layout/Organisation";
import { connectPath, GMAIL_DAILY_LIMIT, LETTERS_DAILY_LIMIT } from "@/lib/email/gmail-connect";
import Strip from "../ui/Strip";
import { staffMemberText } from "@/lib/staff-member";
import styles from "./GmailConnect.module.css";
import { emailCopy } from "./copy";

const copy = emailCopy.gmail;

/** How connecting ended, in words, by the page's `gmail` parameter, which can hold anything: one not here says nothing. */
const OUTCOME_WORDS: Partial<Record<string, string>> = copy.outcomes;
const LIMIT = GMAIL_DAILY_LIMIT.toLocaleString(STAFF_WORDS_LOCALE);
const LETTERS_LIMIT = LETTERS_DAILY_LIMIT.toLocaleString(STAFF_WORDS_LOCALE);

/** Each way connecting can end, in its tone: green connected or disconnected, amber when you didn't allow it, red any error. */
const OUTCOME_TONES: Record<string, "green" | "amber"> = {
  connected: "green",
  disconnected: "green",
  refused: "amber",
};

/**
 * What connecting a Gmail means, said before it goes to Google: which
 * account, then in bullets what it's for, what the site reads, and the
 * daily limit; then the button, which goes to Google and comes back to
 * `back`. It's pending from its click until Google's page comes, which can
 * take a moment, and not when the browser's Back shows this page again.
 * For the letters inbox (`lettersInbox`), what connecting it means for
 * supporters' letters, and its own limit.
 */
export function GmailConnect({ back, lettersInbox = false }: { back: string; lettersInbox?: boolean }) {
  const [leaving, leave] = useLeaving();
  return (
    <div className={styles.connect}>
      {!lettersInbox && <p>{copy.intro}</p>}
      <ul>
        {(lettersInbox ? copy.lettersInboxExplain : copy.explain).map((line) => (
          <li key={line}>{line}</li>
        ))}
        <li>{lettersInbox ? copy.lettersInboxLimit(LETTERS_LIMIT) : copy.limit(LIMIT)}</li>
      </ul>
      <ButtonAnchor variant="primary" size="small" fit href={connectPath(back)} pending={leaving} onClick={leave}>
        {copy.connect}
      </ButtonAnchor>
    </div>
  );
}

/** How many an account has sent of today's limit: the letters inbox's own, for it. */
export function SentToday({ sent, lettersInbox = false }: { sent: number; lettersInbox?: boolean }) {
  return <Muted>{copy.sentToday(sent, lettersInbox ? LETTERS_LIMIT : LIMIT)}</Muted>;
}

/**
 * How connecting ended, when Google has sent the staff member `me` back
 * here, in its tone: another account than theirs names theirs.
 */
export function GmailOutcome({
  outcome,
  me,
  lettersInbox = false,
}: {
  outcome: string;
  me: string;
  /** You're logged in as the letters inbox, whose Gmail sends no mailings. */
  lettersInbox?: boolean;
}) {
  const { name } = useOrganisation();
  const words =
    outcome === "other-account"
      ? copy.otherAccount(staffMemberText(me), name)
      : outcome === "connected" && lettersInbox
        ? copy.outcomes.connectedLettersInbox
        : OUTCOME_WORDS[outcome];
  if (!words) return null;
  return (
    <Strip tone={OUTCOME_TONES[outcome] ?? "red"} announce>
      {words}
    </Strip>
  );
}

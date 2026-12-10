"use client";

import { useOrganisation } from "@/components/layout/Organisation";
import { useState, type ReactNode } from "react";
import { changeBlocks, type Change } from "@/lib/letters/changes";
import MailFold from "./MailFold";
import ThreadEmail from "./ThreadEmail";
import ThreadText from "./ThreadText";
import styles from "./LetterChanges.module.css";
import { lettersCopy } from "./copy";

const copy = lettersCopy.letterChanges;

/** A run of changes, what was added marked and what was cut struck through. */
function Changes({ changes }: { changes: Change[] }) {
  return (
    <div className={styles.changed}>
      {changes.map((change, i) =>
        change.kind === "added" ? (
          <ins key={i}>{change.text}</ins>
        ) : change.kind === "removed" ? (
          <del key={i}>{change.text}</del>
        ) : (
          <span key={i}>{change.text}</span>
        ),
      )}
    </div>
  );
}

/**
 * A supporter's letter as an email (ThreadEmail), its body the changes they
 * made to the draft the campaign gave them: each paragraph they changed,
 * added or cut, word by word, and between them, the paragraphs they left
 * alone, folded (MailFold) to a line saying how many, as the campaign's
 * text is known already. At the right of the subject's line, a
 * button shows the letter as sent instead, then the changes again, folded. With no
 * draft kept, the letter alone, and no button.
 */
export default function LetterChanges({
  from,
  to,
  at,
  subject,
  sent,
  draft,
}: {
  from: ReactNode;
  to: string;
  at: Date | null;
  subject: string;
  sent: string;
  draft: string | null;
}) {
  const organisation = useOrganisation();
  const [asSent, setAsSent] = useState(false);
  const email = { from, to, at, subject };
  if (draft === null) {
    return (
      <ThreadEmail organisation={organisation} {...email}>
        <div className={styles.text}>
          <ThreadText text={sent} />
        </div>
      </ThreadEmail>
    );
  }
  const toggle = (
    <button type="button" className={styles.toggle} onClick={() => setAsSent(!asSent)}>
      {asSent ? copy.showChanges : copy.asSent}
    </button>
  );
  return (
    <ThreadEmail organisation={organisation} {...email} action={toggle}>
      {asSent ? (
        <div className={styles.text}>
          <ThreadText text={sent} />
        </div>
      ) : (
        <div className={styles.changes}>
          {changeBlocks(draft, sent).map((block, i) =>
            block.kind === "changed" ? (
              <Changes key={i} changes={block.changes} />
            ) : (
              <MailFold key={i} summary={copy.folded(block.paragraphs.length)}>
                <ThreadText text={block.paragraphs.join("\n\n")} />
              </MailFold>
            ),
          )}
        </div>
      )}
    </ThreadEmail>
  );
}

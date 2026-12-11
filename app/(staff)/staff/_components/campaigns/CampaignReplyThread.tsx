"use client";

// A supporter's letter's thread on its page, on the client, as what goes
// under each message is a function the thread is given.
import { useOrganisation } from "@/components/layout/Organisation";
import type { ReactNode } from "react";
import { answeredByHand } from "@/lib/asks/asks";
import type { Ask } from "@/lib/asks/records.server";
import type { FormResult } from "@/lib/form-result";
import type { SupporterLetterDetails } from "@/lib/letters/records.server";
import type { Politician } from "@/lib/politicians/records.server";
import { SupporterLetterThread } from "../letters/LetterThread";
import { NothingToDo } from "../mailings/AnswerableReply";
import styles from "../mailings/AnswerableReply.module.css";
import { ReplyDealt } from "../mailings/MailingReplyThread";
import { SetAnswer, type SetStatus } from "../politicians/AskRow";

/**
 * A supporter's letter's thread (SupporterLetterThread), each message
 * saying who said it needed nothing. Under the politician's reply waiting
 * for staff (`waiting`), if any: Set answer, for the answer to the
 * campaign's ask (`ask`) where staff record it, and Nothing to do
 * (`deal`). The site relays the reply to the supporter, so there's no
 * answer to write. A reply someone else has dealt with since is said at
 * the page's top.
 */
export default function CampaignReplyThread({
  letter,
  link,
  waiting,
  politician,
  ask,
  setStatus,
  deal,
}: {
  letter: SupporterLetterDetails;
  link?: ReactNode;
  waiting: number | null;
  politician: Politician;
  ask: Ask | undefined;
  setStatus: SetStatus;
  deal: (form: FormData) => Promise<FormResult<"gone">>;
}) {
  const organisation = useOrganisation();
  return (
    <SupporterLetterThread
      organisation={organisation}
      letter={letter}
      link={link}
      foot={(message) => (
        <>
          <ReplyDealt message={message} />
          {message.id === waiting && (
            <div className={`${styles.actions} ${styles.buttons}`}>
              {ask && answeredByHand(ask.slug) && (
                <SetAnswer politician={politician} ask={ask} setStatus={setStatus} look="primary" />
              )}
              <NothingToDo action={deal} fields={{ replyId: String(message.id) }} />
            </div>
          )}
        </>
      )}
    />
  );
}

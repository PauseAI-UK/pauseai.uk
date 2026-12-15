"use client";

// A mailing's letter's thread on its page, on the client, as what opens an
// answer (AnswerableReply's) is a function its Reply button is given.
import { useOrganisation } from "@/components/layout/Organisation";
import type { ReactNode } from "react";
import { Muted } from "@/components/ui/Text";
import { named } from "@/lib/email-parsing/addresses";
import type { FormResult } from "@/lib/form-result";
import type { LetterThread as Thread, ThreadMessage } from "@/lib/letters/threads.server";
import { staffTime } from "@/lib/staff-time";
import AnswerableReply, { NothingToDo, ReplyButton, type AnswerAction } from "./AnswerableReply";
import { MailingLetter } from "./MailingLetter";
import LetterThread from "../letters/LetterThread";
import styles from "./AnswerableReply.module.css";
import { mailingsCopy } from "./copy";
import { StaffSentence } from "../ui/StaffMember";
import { SetAnswer, type SetStatus } from "../politicians/AskRow";
import { answeredByHand } from "@/lib/asks/asks";
import type { Ask } from "@/lib/asks/records.server";
import type { Politician } from "@/lib/politicians/records.server";

const copy = mailingsCopy.answers;

/**
 * Who dealt with a message of a letter's thread: who said a reply needed
 * nothing, and who sent our answer from its page; and, under a reply whose
 * answer may not have gone, where to check before answering again.
 */
export function ReplyDealt({ message }: { message: ThreadMessage }) {
  const organisation = useOrganisation();
  return (
    <>
      {message.dealtBy && (
        <p className={styles.dealt}>
          <StaffSentence
            words={(who) => copy.nothingDone(who, staffTime(message.dealtAt!, organisation))}
            email={message.dealtBy}
          />
        </p>
      )}
      {message.sentBy && (
        <p className={styles.dealt}>
          <StaffSentence words={copy.sentBy} email={message.sentBy} />
        </p>
      )}
      {message.unsureAnswerFrom && <p className={styles.dealt}>{copy.unsureSent(message.unsureAnswerFrom)}</p>}
    </>
  );
}

/** The reply waiting for staff, the latest of the politician's side's, with the mailbox it came to. */
export type WaitingReply = { id: number; account: string };

/**
 * One of a mailing's letters' thread (LetterThread), each message saying
 * who dealt with it: who said a reply needed nothing, and who sent our
 * answer from this page. Under its last message, once the politician has
 * replied (`latest`, their latest reply): Reply, or Follow up when the last
 * is ours, which opens an answer to their latest at the foot of the thread,
 * from the mailbox it came to, as the letter's From name, whatever's been
 * done about it, so setting their answer first still leaves it. Under the
 * reply waiting for staff (`waiting`), if any: Set answer, for the answer to
 * the mailing's ask (`asked`) where staff record it, and Nothing to do
 * (`deal`); or, if the staff member can't answer from its mailbox
 * (`canAnswer`), whose mailbox it came to, as only they can. A reply someone
 * else has dealt with since is said at the page's top.
 */
export default function MailingReplyThread({
  thread,
  link,
  waiting,
  latest,
  canAnswer,
  asked,
  deal,
  answer,
}: {
  thread: Thread;
  link?: ReactNode;
  waiting: WaitingReply | null;
  latest: WaitingReply | null;
  canAnswer: boolean;
  /** The politician, the mailing's ask, if it makes one, and what sets their answer to it, among the reply's buttons. */
  asked?: { politician: Politician; ask: Ask | undefined; setStatus: SetStatus };
  deal: (form: FormData) => Promise<FormResult<"gone">>;
  answer: AnswerAction;
}) {
  const organisation = useOrganisation();
  const reply = waiting && thread.messages.find((message) => message.id === waiting.id);
  const theirs = latest && thread.messages.find((message) => message.id === latest.id);
  const last = thread.messages.at(-1);
  // Set answer, for an ask staff record, plainer beside Reply.
  const setAnswer = asked?.ask && answeredByHand(asked.ask.slug) && (
    <SetAnswer
      politician={asked.politician}
      ask={asked.ask}
      setStatus={asked.setStatus}
      look={canAnswer ? "ghost" : "primary"}
    />
  );

  const foot = (write?: () => void) =>
    function Foot(message: ThreadMessage) {
      const answers = message === last && write && <ReplyButton write={write} followUp={message.fromUs} />;
      return (
        <>
          <ReplyDealt message={message} />
          {message === reply ? (
            <div className={`${styles.actions} ${styles.buttons}`}>
              {canAnswer ? answers : <Muted>{copy.answerElsewhere(waiting!.account)}</Muted>}
              {setAnswer}
              <NothingToDo action={deal} fields={{ replyId: String(message.id) }} />
            </div>
          ) : (
            answers && <div className={`${styles.actions} ${styles.buttons}`}>{answers}</div>
          )}
        </>
      );
    };

  const shown = (write?: () => void) => (
    <LetterThread
      organisation={organisation}
      thread={thread}
      link={link}
      showLetter={(doc) => <MailingLetter doc={doc} />}
      foot={foot(write)}
    />
  );

  if (!theirs || !canAnswer) return shown();
  return (
    <AnswerableReply
      replyId={theirs.id}
      from={named(thread.fromName, latest.account)}
      to={named(theirs.fromName, theirs.fromAddress)}
      subject={theirs.subject}
      answer={answer}
    >
      {shown}
    </AnswerableReply>
  );
}

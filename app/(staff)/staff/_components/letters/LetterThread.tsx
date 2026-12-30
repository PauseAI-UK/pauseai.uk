import { staffHref } from "@/lib/staff-links";
import type { Organisation } from "@/lib/organisations";
import type { ReactNode } from "react";
import { Muted } from "@/components/ui/Text";
import type { LetterDoc } from "@/lib/letters/format";
import type { SupporterLetterDetails } from "@/lib/letters/records.server";
import type { LetterThread as ThreadData, ThreadMessage } from "@/lib/letters/threads.server";
import { named } from "@/lib/email-parsing/addresses";
import { gmailMessageLink } from "@/lib/gmail-links";
import LetterChanges from "./LetterChanges";
import MailFold from "./MailFold";
import ThreadEmail from "./ThreadEmail";
import ThreadText from "./ThreadText";
import OpenInGmail from "../ui/OpenInGmail";
import StaffLink from "../ui/StaffLink";
import Strip from "../ui/Strip";
import styles from "./LetterThread.module.css";
import { lettersCopy } from "./copy";

const copy = lettersCopy.letterThread;

/** In place of a letter's text that isn't kept: a short note saying why, and `link`, the way to it in Gmail. */
function NoText({ note, link }: { note: string; link: ReactNode }) {
  return (
    <div className={styles.noText}>
      <p>{note}</p>
      {link}
    </div>
  );
}

/**
 * A message's text, then the mail it quotes and its footer, if any, folded
 * (MailFold). An automatic reply shows only its first paragraph, and folds
 * the rest of it, with what it quotes and its footer, in one, as it's rarely
 * worth reading.
 */
export function MessageText({ text, quoted, auto = false }: { text: string; quoted: string; auto?: boolean }) {
  const [first, ...rest] = auto ? text.split(/\n\s*\n/) : [text];
  const folded = auto ? [...rest, quoted].filter(Boolean).join("\n\n") : "";
  return (
    <div className={styles.message}>
      <div className={styles.text}>
        <ThreadText text={first} />
      </div>
      {folded && (
        <MailFold summary={copy.autoInFull}>
          <ThreadText text={folded} />
        </MailFold>
      )}
      {!auto && quoted && (
        <MailFold summary={copy.quoted}>
          <ThreadText text={quoted} />
        </MailFold>
      )}
    </div>
  );
}

/** The thread's section: its heading, `link`, if any, at its right, over its messages. */
export function Thread({
  title = copy.title,
  link,
  children,
}: {
  title?: string;
  link?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="letter-thread" className={styles.thread}>
      <div className={styles.heading}>
        <h2 id="letter-thread">{title}</h2>
        {link}
      </div>
      {children}
    </section>
  );
}

/**
 * One of PauseAI's letters' thread, beside its page's ask and history,
 * Open in Gmail at the right of its heading if Gmail sent it, each message
 * as an email: the letter as it went, from the Gmail it went from; or, for an imported one, whose text isn't kept, a note saying so
 * with `link`, the way to it in Gmail, beside it, in its place. Then each
 * reply and answer, oldest first, each with what `foot` puts under its
 * words, such as who dealt with it and what to do with it.
 */
export default function LetterThread({
  thread,
  link,
  showLetter,
  foot,
  organisation,
}: {
  thread: ThreadData;
  link?: ReactNode;
  /** The letter as it reads, a mailing's letter (MailingLetter). */
  showLetter: (letter: LetterDoc) => ReactNode;
  foot?: (message: ThreadMessage) => ReactNode;
  organisation: Organisation;
}) {
  const politician = named(thread.to.name, thread.to.email);
  const ours = thread.sentFrom
    ? named(thread.fromName, thread.sentFrom)
    : (thread.fromName ?? lettersCopy.letters.fromPauseai);
  const kept = thread.letter !== null;
  // Gmail opens a thread by its ID as it does a message, so one Gmail sent opens there, replies and all.
  const inGmail = thread.gmailThreadId && (
    <OpenInGmail href={gmailMessageLink(thread.sentFrom!, thread.gmailThreadId)} account={thread.sentFrom!} />
  );
  return (
    <Thread link={inGmail}>
      <ThreadEmail
        organisation={organisation}
        from={ours}
        to={politician}
        at={thread.sentAt}
        subject={thread.subject || thread.mailingTitle}
        missing={!kept}
      >
        {thread.letter ? (
          <>
            {thread.approximate && (
              <div className={styles.approximate}>
                <Strip tone="amber">{copy.approximate}</Strip>
              </div>
            )}
            {showLetter(thread.letter)}
          </>
        ) : (
          <NoText note={copy.noText} link={link} />
        )}
      </ThreadEmail>
      {thread.messages.map((message) => (
        <ThreadEmail
          organisation={organisation}
          key={message.id}
          from={named(message.fromName, message.fromAddress)}
          to={message.fromUs ? politician : ours}
          cc={message.cc}
          at={message.at}
          subject={message.subject}
        >
          {message.text === null ? (
            <Muted>{copy.unreadable}</Muted>
          ) : (
            <MessageText text={message.text} quoted={message.quoted} auto={message.auto} />
          )}
          {foot?.(message)}
        </ThreadEmail>
      ))}
      {thread.messages.length === 0 && (
        <p>
          <Muted>{copy.noReplies}</Muted>
        </p>
      )}
    </Thread>
  );
}

/**
 * A supporter's letter as an email, in a thread as PauseAI's are: from
 * them, leading to their supporter page once they're linked to one, to
 * their MP, when it went, with its subject. One from the letters inbox
 * shows its text against the draft it was written from (LetterChanges).
 * For another, whose text the site doesn't have, a note saying so, with
 * `link`, the way to it in Gmail, in its place. Then each message kept, both ways, oldest first,
 * each with what `foot` puts under its words, such as who dealt with it and what to do with it.
 */
export function SupporterLetterThread({
  letter,
  link,
  foot,
  organisation,
}: {
  letter: SupporterLetterDetails;
  link?: ReactNode;
  foot?: (message: ThreadMessage) => ReactNode;
  organisation: Organisation;
}) {
  const sender = named(letter.senderName, letter.senderEmail);
  const mp = named(letter.mpName, letter.mpEmail);
  const { sent } = letter;
  const from =
    letter.supporterId === null ? (
      sender
    ) : (
      <StaffLink href={staffHref.supporter(letter.supporterId)}>{sender}</StaffLink>
    );
  const email = { from, to: mp, at: letter.sentAt, subject: letter.subject || letter.campaignTitle };
  // One sent by Gmail opens there, at the right of the heading, as PauseAI's do.
  const { inGmail } = letter;
  return (
    <Thread
      link={
        inGmail && <OpenInGmail href={gmailMessageLink(inGmail.account, inGmail.threadId)} account={inGmail.account} />
      }
    >
      {sent ? (
        <LetterChanges {...email} sent={sent.text} draft={sent.draft} />
      ) : (
        <ThreadEmail organisation={organisation} {...email} missing>
          <NoText note={copy.supporterNoText} link={link} />
        </ThreadEmail>
      )}
      {letter.messages.map((message) => (
        <ThreadEmail
          organisation={organisation}
          key={message.id}
          from={named(message.fromName, message.fromAddress)}
          to={message.fromSupporter ? mp : sender}
          cc={message.cc}
          at={message.at}
          subject={message.subject}
        >
          {message.text === null ? (
            <Muted>{copy.unreadable}</Muted>
          ) : (
            <MessageText text={message.text} quoted={message.quoted} auto={message.auto} />
          )}
          {foot?.(message)}
        </ThreadEmail>
      ))}
    </Thread>
  );
}

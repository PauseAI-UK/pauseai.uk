"use client";

import { useOrganisation } from "@/components/layout/Organisation";
import { useState, type ReactNode } from "react";
import { Muted } from "@/components/ui/Text";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import type { ChatMessage, WaitingPerson } from "@/lib/broadcasts/waiting-room.server";
import { toText, type LetterDoc } from "@/lib/letters/format";
import { staffTime } from "@/lib/staff-time";
import type { FormResult } from "@/lib/form-result";
import AnswerableReply, { NothingToDo, ReplyButton, type AnswerAction } from "../mailings/AnswerableReply";
import { ChatBubble, ChatWall, draftBubble, MessageWords, sentByWords } from "./TextBubble";
import { waitingMessageAnchor } from "@/lib/broadcasts/waiting-room";
import styles from "./WaitingRoom.module.css";

const replies = broadcastsCopy.broadcastPages.replies;

/** What a row's answer sends: words to them (`answer`), or that they need nothing more (`nothing`). */
export type WaitingAnswerActions = {
  answer: AnswerAction;
  nothing: (form: FormData) => Promise<FormResult<"gone">>;
};

/**
 * A chat, as WhatsApp shows it: theirs at the left, ours at the right in
 * green, each as a broadcast's replies are (MessageWords), ours with who
 * sent it before its time, where that's known.
 */
function WaitingChat({ messages }: { messages: ChatMessage[] }) {
  const organisation = useOrganisation();
  return (
    <ChatWall>
      {messages.map((message) => (
        <ChatBubble
          key={message.id}
          id={waitingMessageAnchor(message.id)}
          ours={message.ours}
          receipt={message.receipt ?? undefined}
          when={[message.sentBy && sentByWords(message.sentBy), staffTime(message.at, organisation)]
            .filter(Boolean)
            .join(" · ")}
        >
          <MessageWords kind={message.kind} body={message.body} />
        </ChatBubble>
      ))}
    </ChatWall>
  );
}

/**
 * Someone's chat, then `children`, what's become of them. For someone held
 * or gone quiet, or let in, a row of buttons after: Reply, which opens our
 * answer under the chat, while WhatsApp takes one, else why not; `decide`,
 * to let them in or dismiss them; and, for someone let in who's waiting for
 * staff, Nothing to do. Someone let in who isn't waiting can be followed up,
 * quietly, as nothing asks for it. Sending a reply leaves the page as it is, so the row
 * stays where it was, open, under the hand that wrote it: the reply goes on
 * the end of the chat here, till the page next loads the chat with it in.
 * Answered so, they need nothing more recorded: Reply is Follow up, quiet,
 * and there's no Nothing to do. Someone gone quiet hasn't answered us,
 * our welcome or a staff member, so theirs is Follow up from the start.
 */
export default function WaitingAnswer({
  person,
  actions,
  decide,
  viewer,
  closedNote,
  children,
}: {
  person: WaitingPerson;
  actions: WaitingAnswerActions;
  /** The staff member looking, who sends what's written here. */
  viewer: string;
  decide?: ReactNode;
  /** What staff can do instead, said after why WhatsApp won't take a reply, while it won't. */
  closedNote?: string;
  children?: ReactNode;
}) {
  // Our replies sent from here, and how many messages the chat had then: once it has more, it has them.
  const [sent, setSent] = useState<{ after: number; messages: ChatMessage[] }>({ after: 0, messages: [] });
  const since = sent.after === person.messages.length ? sent.messages : [];
  const messages = [...person.messages, ...since];
  const replied = since.length > 0;
  // Held or gone quiet: Approve and Reject (`decide`) come first.
  const deciding = person.state === "held" || person.state === "asked";
  // Let in, and nothing of theirs waits for staff: Follow up alone.
  const followingUp = person.state === "let-in" && !person.toAnswer;
  const answer: AnswerAction = async (id, draftId, body) => {
    const result = await actions.answer(id, draftId, body);
    if (result.ok) {
      // A draft that went is a doc, as the server checked, sent by the viewer, as the server keeps it.
      const reply = {
        id: -1 - since.length,
        at: new Date(),
        ours: true,
        kind: null,
        body: toText(body as LetterDoc),
        sentBy: viewer.toLowerCase(),
        receipt: { kind: "sent" } as const,
      };
      setSent({ after: person.messages.length, messages: [...since, reply] });
    }
    return result;
  };
  if (!deciding && !person.toAnswer && !followingUp) {
    return (
      <>
        <WaitingChat messages={messages} />
        {children}
      </>
    );
  }
  return (
    <AnswerableReply replyId={person.id} from="" to="" subject="" answer={answer} shell={draftBubble} text>
      {(write) => (
        <>
          <WaitingChat messages={messages} />
          {children}
          {!person.answerable && <Muted>{[replies.windowClosed, closedNote].filter(Boolean).join(" ")}</Muted>}
          <div className={styles.buttons}>
            {/* Beside Approve and Reject, Reply comes last, and quieter, as deciding comes first. */}
            {/* Once a reply has gone from here, they're answered: Follow up, quiet, and nothing else to record. */}
            {decide}
            {person.toAnswer && person.answerable && write && (
              <ReplyButton write={write} followUp={replied} quiet={replied} />
            )}
            {person.toAnswer && !replied && <NothingToDo action={actions.nothing} fields={{ id: String(person.id) }} />}
            {followingUp && person.answerable && write && <ReplyButton write={write} followUp quiet />}
            {deciding && person.answerable && write && (
              <ReplyButton write={write} followUp={replied || person.state === "asked" || person.waitsOnThem} quiet />
            )}
          </div>
        </>
      )}
    </AnswerableReply>
  );
}

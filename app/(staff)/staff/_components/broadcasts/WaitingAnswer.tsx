"use client";

import type { ReactNode } from "react";
import { Muted } from "@/components/ui/Text";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import type { WaitingPerson } from "@/lib/broadcasts/waiting-room.server";
import { staffTime } from "@/lib/staff-time";
import type { FormResult } from "@/lib/form-result";
import AnswerableReply, { ReplyButton, type AnswerAction } from "../mailings/AnswerableReply";
import { NothingToDo } from "./ReplyActions";
import { ChatBubble, ChatWall, draftBubble, MessageWords } from "./TextBubble";
import styles from "./WaitingRoom.module.css";

const replies = broadcastsCopy.broadcastPages.replies;

/** What a row's answer sends: words to them (`answer`), or that they need nothing more (`nothing`). */
export type WaitingAnswerActions = {
  answer: AnswerAction;
  nothing: (form: FormData) => Promise<FormResult<"gone">>;
};

/** A chat, as WhatsApp shows it: theirs at the left, ours at the right in green, each as a broadcast's replies are (MessageWords). */
function WaitingChat({ person }: { person: WaitingPerson }) {
  return (
    <ChatWall>
      {person.messages.map((message) => (
        <ChatBubble key={message.id} ours={message.ours} when={staffTime(message.at)}>
          <MessageWords kind={message.kind} body={message.body} />
        </ChatBubble>
      ))}
    </ChatWall>
  );
}

/**
 * Someone's chat, then `children`, what's become of them. For someone held,
 * or let in and waiting for staff, a row of buttons after: Reply, which
 * opens our answer under the chat, while WhatsApp takes one, else why not;
 * `decide`, to let them in or dismiss them; and, for someone let in,
 * Nothing to do.
 */
export default function WaitingAnswer({
  person,
  actions,
  decide,
  children,
}: {
  person: WaitingPerson;
  actions: WaitingAnswerActions;
  decide?: ReactNode;
  children?: ReactNode;
}) {
  if (person.state !== "held" && !person.toAnswer) {
    return (
      <>
        <WaitingChat person={person} />
        {children}
      </>
    );
  }
  return (
    <AnswerableReply replyId={person.id} from="" to="" subject="" answer={actions.answer} shell={draftBubble} text>
      {(write) => (
        <>
          <WaitingChat person={person} />
          {children}
          {!person.answerable && <Muted>{replies.windowClosed}</Muted>}
          <div className={styles.buttons}>
            {/* Beside Approve and Reject, Reply comes last, and quieter, as deciding comes first. */}
            {decide}
            {person.toAnswer && person.answerable && write && <ReplyButton write={write} />}
            {person.toAnswer && <NothingToDo action={actions.nothing} fields={{ id: String(person.id) }} />}
            {!person.toAnswer && person.answerable && write && <ReplyButton write={write} quiet />}
          </div>
        </>
      )}
    </AnswerableReply>
  );
}

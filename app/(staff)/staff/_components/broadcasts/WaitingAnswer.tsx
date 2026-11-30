"use client";

import type { ReactNode } from "react";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Muted } from "@/components/ui/Text";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { TEXT_SENDER_NAME } from "@/lib/broadcasts/broadcasts";
import type { WaitingPerson } from "@/lib/broadcasts/waiting-room.server";
import { staffTime } from "@/lib/staff-time";
import type { FormResult } from "@/lib/form-result";
import AnswerableReply, { ReplyButton, type AnswerAction } from "../mailings/AnswerableReply";
import { Refusal, ResultForm } from "../ui/ResultForm";
import { ChatBubble, ChatWall, LinkedText } from "./TextBubble";
import styles from "./WaitingRoom.module.css";

const replies = broadcastsCopy.broadcastPages.replies;

/** What a row's answer sends: words to them (`answer`), or that they need nothing more (`nothing`). */
export type WaitingAnswerActions = {
  answer: AnswerAction;
  nothing: (form: FormData) => Promise<FormResult<"gone">>;
};

/** A chat, as WhatsApp shows it: theirs at the left, ours at the right in green. */
function WaitingChat({ person }: { person: WaitingPerson }) {
  return (
    <ChatWall>
      {person.messages.map((message) => (
        <ChatBubble key={message.id} ours={message.ours} when={staffTime(message.at)}>
          {message.body ? <LinkedText text={message.body} /> : <em>{message.kind}</em>}
        </ChatBubble>
      ))}
    </ChatWall>
  );
}

/** Our answer being written, as a bubble of ours. */
const ourShell = (draft: ReactNode) => (
  <ChatWall>
    <ChatBubble who={TEXT_SENDER_NAME} when="" ours>
      {draft}
    </ChatBubble>
  </ChatWall>
);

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
    <AnswerableReply replyId={person.id} from="" to="" subject="" answer={actions.answer} shell={ourShell}>
      {(write) => (
        <>
          <WaitingChat person={person} />
          {children}
          {!person.answerable && <Muted>{replies.windowClosed}</Muted>}
          <div className={styles.buttons}>
            {person.answerable && write && <ReplyButton write={write} />}
            {decide}
            {person.toAnswer && (
              <ResultForm action={actions.nothing} says={broadcastsCopy.broadcastPages.refusals.deal} atTop={["gone"]}>
                <input type="hidden" name="id" value={person.id} />
                <SubmitButton variant="ghost" size="small" fit>
                  {replies.nothing}
                </SubmitButton>
                <Refusal />
              </ResultForm>
            )}
          </div>
        </>
      )}
    </AnswerableReply>
  );
}

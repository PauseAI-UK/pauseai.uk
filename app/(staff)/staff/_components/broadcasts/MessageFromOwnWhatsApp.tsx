"use client";

import { buttonClass } from "@/components/ui/Button";
import type { FormResult } from "@/lib/form-result";
import { chatLink } from "@/lib/broadcasts/waiting-room";
import { waitingRoomCopy } from "@/lib/broadcasts/waiting-room-copy";
import type { CommunityLink, WaitingPerson } from "@/lib/broadcasts/waiting-room.server";
import ExternalLink from "../ui/ExternalLink";
import { Refusal, ResultForm } from "../ui/ResultForm";

const copy = waitingRoomCopy.page;

/**
 * Opens a chat with them in the staff member's own WhatsApp, for someone
 * WhatsApp won't let our number write to: the message that gives the
 * community's link typed, once one is set. As the chat opens, `messaged`
 * records who opened it, and approves them if they wait to be, since the
 * site can't see what's sent.
 */
export default function MessageFromOwnWhatsApp({
  person,
  link,
  messaged,
}: {
  person: WaitingPerson;
  link?: CommunityLink;
  messaged: (form: FormData) => Promise<FormResult<"gone">>;
}) {
  return (
    <ResultForm action={messaged} says={{ gone: copy.refused.gone }} atTop={["gone"]}>
      <input type="hidden" name="id" value={person.id} />
      <ExternalLink
        href={chatLink(person.number, link && waitingRoomCopy.texts.link(link.link))}
        className={buttonClass({ variant: person.state === "let-in" ? "ghost" : "primary", size: "small", fit: true })}
        onClick={(event) => event.currentTarget.closest("form")!.requestSubmit()}
      >
        {copy.message}
      </ExternalLink>
      <Refusal />
    </ResultForm>
  );
}

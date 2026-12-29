"use client";

import { useFormStatus } from "react-dom";
import { ButtonAnchor } from "@/components/ui/Button";
import { chatLink } from "@/lib/broadcasts/waiting-room";
import { waitingRoomCopy } from "@/lib/broadcasts/waiting-room-copy";
import type { DecisionRefusal } from "@/lib/broadcasts/waiting-room.server";
import type { FormResult } from "@/lib/form-result";
import { Refusal, ResultForm } from "../ui/ResultForm";

const copy = waitingRoomCopy.page;

type To = {
  /** Their number, as +447…. */
  number: string;
  /** The community's link, which the message typed for them gives. */
  link: string;
};

/** The chat with them, the message our number would have sent with the link typed in it. */
const chat = ({ number, link }: To) => ({
  href: chatLink(number, waitingRoomCopy.texts.link(link)),
  target: "_blank",
  rel: "noopener noreferrer",
});

/** The link that approves them too: it sends the form around it as the chat opens. */
function ApprovingLink(to: To) {
  const { pending } = useFormStatus();
  return (
    <ButtonAnchor
      {...chat(to)}
      variant="primary"
      size="small"
      pending={pending}
      onClick={(event) => event.currentTarget.closest("form")!.requestSubmit()}
    >
      {copy.approveInWhatsApp}
    </ButtonAnchor>
  );
}

/**
 * For someone who last wrote over a day ago, whom WhatsApp won't let our
 * number send the community's link: opens a chat with them in the staff
 * member's own WhatsApp, the message with the link typed, for them to send.
 * With `approve`, for someone not yet decided, it approves them (`id`) as
 * the chat opens, as the site can't tell whether the message is sent.
 */
export default function SendLinkInWhatsApp({
  id,
  approve,
  ...to
}: To & { id: number; approve?: (form: FormData) => Promise<FormResult<DecisionRefusal>> }) {
  if (!approve) {
    return (
      <ButtonAnchor {...chat(to)} variant="ghost" size="small" fit>
        {copy.sendInWhatsApp}
      </ButtonAnchor>
    );
  }
  return (
    <ResultForm action={approve} says={copy.refused} atTop={["gone"]}>
      <input type="hidden" name="id" value={id} />
      <ApprovingLink {...to} />
      <Refusal />
    </ResultForm>
  );
}

"use client";

import { byChannel, FIRST_PROVIDER } from "@/lib/providers";
import { useState, type ComponentProps } from "react";
import type { Channel } from "@/lib/supporters/contact-permissions";
import { EMPTY_MAILING_DOC } from "@/lib/mailings/doc";
import BroadcastWriter from "./BroadcastWriter";

/**
 * A broadcast's writer that follows Email or text: while the channel picked
 * isn't the draft's own, as on New broadcast before any is, the sections
 * after it are that channel's, blank and greyed, till a Consent by it is
 * chosen, so what's to come matches the choice. Picking the draft's own
 * channel again shows it as it was. `fresh` is New broadcast, whose Consent
 * makes the draft.
 */
export default function ChannelWriter({
  fresh = false,
  ...props
}: Omit<ComponentProps<typeof BroadcastWriter>, "blank" | "chosen" | "onChannel" | "creating"> & { fresh?: boolean }) {
  // A mailing's channel as the Consent filter's: a text's is a phone's.
  const own: Channel = byChannel(props.draft.channel, { email: "email", text: "phone" });
  const [channel, setChannel] = useState<Channel | "">(fresh ? "" : own);
  if (!fresh && channel === own) {
    return <BroadcastWriter {...props} key={own} chosen={channel} onChannel={setChannel} />;
  }
  const shown = channel === "phone" ? ("text" as const) : ("email" as const);
  const draft = {
    ...props.draft,
    channel: shown,
    provider: FIRST_PROVIDER[shown],
    subject: "",
    body: EMPTY_MAILING_DOC,
    template: null,
  };
  // To no one yet, as who it goes to depends on the Consent still to be chosen; an email can always be sent, a text only with a backend.
  const data = { ...props.data, count: 0, recipients: [], sends: channel === "phone" ? props.data.textsSend : true };
  return (
    <BroadcastWriter
      {...props}
      key={`blank-${draft.channel}`}
      data={data}
      draft={draft}
      blank
      creating={fresh}
      chosen={channel}
      onChannel={setChannel}
    />
  );
}

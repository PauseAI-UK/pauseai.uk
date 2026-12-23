"use client";

// WriterSend's examples, which log what they send (WriterSend.gallery.tsx).
import { Logged } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import { textCost } from "@/lib/broadcasts/broadcasts";
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { broadcastActions } from "./BroadcastWriter.gallery.client";
import { exampleBroadcastEmail, exampleBroadcastText } from "./BroadcastWriter.examples";
import WriterSend from "./WriterSend";

export function WriterSendExample({ text = false }: { text?: boolean }) {
  const { id, channel, provider, dueAt, version } = text ? exampleBroadcastText : exampleBroadcastEmail;
  return (
    <Logged>
      {(log) => {
        const actions = broadcastActions(log);
        return (
          <WriterSend
            id={id}
            channel={channel}
            count={412}
            atOnce={412}
            rolling={null}
            dueAt={dueAt}
            endsOn={null}
            cost={text ? textCost(412, DEFAULT_ORGANISATION) : null}
            from={text ? { address: null, name: "PauseAI UK" } : { address: "hello@pauseai.uk", name: "PauseAI UK" }}
            provider={provider}
            problems={text ? ["no-template"] : []}
            toSubmit={0}
            disabled={text}
            saveNow={async () => true}
            schedule={() => actions.schedule(id, version)}
            stale={() => false}
            conflicted={log("conflicted")}
            deleteDraft={actions.deleteDraft}
          />
        );
      }}
    </Logged>
  );
}

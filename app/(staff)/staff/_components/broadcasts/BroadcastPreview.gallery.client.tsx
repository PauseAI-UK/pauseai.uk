"use client";

// BroadcastPreview's example, which logs its test copy (BroadcastPreview.gallery.tsx).
import { Logged } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import BroadcastPreview from "./BroadcastPreview";
import { exampleBroadcastData, exampleBroadcastEmail, exampleLinkCard } from "./BroadcastWriter.examples";

export function BroadcastPreviewExample() {
  return (
    <Logged>
      {(log) => (
        <BroadcastPreview
          data={exampleBroadcastData}
          draft={exampleBroadcastEmail}
          body={exampleBroadcastEmail.body}
          text={null}
          subject={exampleBroadcastEmail.subject}
          from="PauseAI UK <hello@pauseai.uk>"
          approval={{ disabled: true, problems: [] }}
          needs={[]}
          said={[]}
          dueAt={exampleBroadcastEmail.dueAt}
          sendTest={async (meets, to) => {
            log("sendTest")(meets, to);
            return to;
          }}
          linkCard={async () => ({ ok: true, card: exampleLinkCard })}
        />
      )}
    </Logged>
  );
}

"use client";

// WriterWho's example (WriterWho.gallery.tsx).
import { Muted } from "@/components/ui/Text";
import { exampleBroadcastData, exampleBroadcastEmail } from "./BroadcastWriter.examples";
import WriterWho from "./WriterWho";

export function WriterWhoExample() {
  return (
    <WriterWho
      data={exampleBroadcastData}
      draft={exampleBroadcastEmail}
      who={<Muted>PauseAI London March</Muted>}
      audience={{ atOnce: 412, rolling: false, eventMessage: false, events: 0 }}
      blank={false}
      calculating={false}
      saveNow={async () => true}
    />
  );
}

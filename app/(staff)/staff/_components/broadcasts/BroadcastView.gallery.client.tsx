"use client";

// BroadcastView's example of a broadcast's page (BroadcastView.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { FormResult } from "@/lib/form-result";
import BroadcastView from "./BroadcastView";
import { BroadcastContact, BroadcastWho } from "./BroadcastFor";
import {
  exampleBroadcastData,
  exampleBroadcastSent,
  exampleBroadcastSummary,
  exampleMessageCopy,
  exampleSupporterChoices,
} from "./BroadcastWriter.examples";

/** A Server Action that does nothing, and answers that it's done, which BroadcastFor's and BroadcastSupporters' examples use too. */
export const nothing = async (): Promise<FormResult<never>> => ({ ok: true });

/** A broadcast's page: an email sent, a text sent, or a text scheduled, waiting for approval. */
export function BroadcastViewExample({ kind }: { kind: "email" | "text" | "scheduled" }) {
  const text = {
    channel: "text" as const,
    provider: "whatsapp" as const,
    sentFrom: "+447700900000",
    body: exampleMessageCopy.body,
  };
  const data =
    kind === "email"
      ? exampleBroadcastSent
      : kind === "text"
        ? {
            ...exampleBroadcastSent,
            summary: { ...exampleBroadcastSummary, channel: "text" as const, provider: "whatsapp" as const, read: 240 },
            written: { ...exampleBroadcastSent.written, ...text },
          }
        : {
            ...exampleBroadcastSent,
            summary: {
              ...exampleBroadcastSummary,
              channel: "text" as const,
              provider: "whatsapp" as const,
              state: "scheduled" as const,
            },
            written: {
              ...exampleBroadcastSent.written,
              ...text,
              state: "scheduled" as const,
              dueAt: new Date("2026-11-07T07:18:00Z"),
            },
          };
  return (
    <BroadcastView
      organisation={DEFAULT_ORGANISATION}
      data={data}
      who={
        <BroadcastWho
          organisation={DEFAULT_ORGANISATION}
          params={exampleBroadcastData.filter.params}
          choices={exampleSupporterChoices}
        />
      }
      contact={<BroadcastContact terms={data.written} consent={DEFAULT_ORGANISATION.consent} />}
      stop={nothing}
      reschedule={nothing}
      resume={nothing}
    />
  );
}

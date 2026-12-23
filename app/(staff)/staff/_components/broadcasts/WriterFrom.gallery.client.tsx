"use client";

// WriterFrom's examples (WriterFrom.gallery.tsx).
import { Controlled } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import type { Provider } from "@/lib/providers";
import { exampleBroadcastData } from "./BroadcastWriter.examples";
import { EmailFrom, TextFrom } from "./WriterFrom";

/** An email from hello@, by its Gmail, which has a daily limit, till another is chosen. */
export function EmailFromExample() {
  return (
    <Controlled<Provider> initial="gmail" show={(provider) => provider}>
      {(provider, set) => (
        <EmailFrom
          address="hello@pauseai.uk"
          name="PauseAI UK"
          provider={provider}
          sender={provider === exampleBroadcastData.sender.provider ? exampleBroadcastData.sender : null}
          days={1}
          onChange={set}
        />
      )}
    </Controlled>
  );
}

export function TextFromExample({ none = false }: { none?: boolean }) {
  return <TextFrom number={none ? null : "+447700900000"} remaining={238} days={2} />;
}

"use client";

// EmailWriter's example, which changes as it's written and logs its files (EmailWriter.gallery.tsx).
import { Controlled, Logged } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import { exampleBroadcastData, exampleBroadcastEmail } from "./BroadcastWriter.examples";
import EmailWriter from "./EmailWriter";

export function EmailWriterExample() {
  const { id, subject, body } = exampleBroadcastEmail;
  return (
    <Logged>
      {(log) => (
        <Controlled initial={{ subject, body }} show={(email) => email.subject}>
          {(email, set) => (
            <EmailWriter
              id={id}
              {...email}
              restored={0}
              data={exampleBroadcastData}
              files={{ files: [], onAdd: log("onAdd"), onRemove: log("onRemove"), problem: "" }}
              onChange={(changes) => set({ ...email, ...changes })}
            />
          )}
        </Controlled>
      )}
    </Logged>
  );
}

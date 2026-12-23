"use client";

// TemplateWriter's example, which changes as it's used and logs what goes to WhatsApp (TemplateWriter.gallery.tsx).
import { Controlled, Logged } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import type { WrittenText } from "@/lib/broadcasts/template-choice";
import { broadcastActions } from "./BroadcastWriter.gallery.client";
import {
  exampleBroadcastData,
  exampleBroadcastText,
  examplePictureId,
  examplePlace,
  exampleTextWords,
} from "./BroadcastWriter.examples";
import TemplateWriter from "./TemplateWriter";
import { useTemplateWriter, type TemplateActions } from "./useTemplateWriter";

function Wired({
  written,
  set,
  actions,
}: {
  written: WrittenText;
  set: (written: WrittenText) => void;
  actions: TemplateActions;
}) {
  const text = useTemplateWriter({
    draft: exampleBroadcastText,
    templates: exampleBroadcastData.templates,
    written,
    change: (changes) => set({ ...written, ...changes }),
    saveNow: async () => true,
    actions,
    unlessStale: (answer) => answer,
  });
  return (
    <TemplateWriter
      text={text}
      draftTemplate={undefined}
      data={exampleBroadcastData}
      restored={0}
      findPlaces={async () => [examplePlace]}
      uploadPicture={async () => ({ pictureId: examplePictureId })}
    />
  );
}

export function TemplateWriterExample() {
  const words = { body: exampleTextWords, header: null, place: null, pictureId: null, buttons: [] };
  const [{ id: condition }] = exampleBroadcastData.conditions;
  return (
    <Logged>
      {(log) => (
        <Controlled<WrittenText>
          initial={{ title: "March meeting point", ...words, textVersion: { condition, ...words } }}
          show={({ title }) => title}
        >
          {(written, set) => <Wired written={written} set={set} actions={broadcastActions(log)} />}
        </Controlled>
      )}
    </Logged>
  );
}

"use client";

// PasteForm's example that logs the names pasted (PasteForm.gallery.tsx).
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import PasteForm from "./PasteForm";

/** The box for names to paste, and Find these, logged; Ctrl+Enter or Cmd+Enter sends it too. */
export function PasteFormExample() {
  return (
    <Logged>
      {(log) => (
        <PasteForm
          action={(form) => {
            log("pasteNames")(form);
            return Promise.resolve({ ok: true });
          }}
          back="/staff/politicians/people?mailing=12"
        />
      )}
    </Logged>
  );
}

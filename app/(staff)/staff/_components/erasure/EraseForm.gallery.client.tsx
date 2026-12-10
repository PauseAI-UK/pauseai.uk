"use client";

// EraseForm's example that logs its Server Action (EraseForm.gallery.tsx).
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import EraseForm from "./EraseForm";

/** The erase page's form, its Erase logged, and answered as done. */
export function EraseFormExample() {
  return (
    <Logged>
      {(log) => (
        <EraseForm
          supporter={{ id: 7, name: "Jane Example" }}
          action={(form) => {
            log("eraseSupporterNow")(form);
            return Promise.resolve({ ok: true });
          }}
        />
      )}
    </Logged>
  );
}

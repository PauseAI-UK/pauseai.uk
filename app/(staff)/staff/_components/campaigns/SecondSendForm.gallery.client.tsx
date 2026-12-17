"use client";

// SecondSendForm's example, which logs what Save sends (SecondSendForm.gallery.tsx).
import { Logged } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import SecondSendForm from "./SecondSendForm";

/** The form, empty or with a second send set, Save logged. */
export function SecondSendFormExample({ at, opening }: { at: Date | null; opening: string | null }) {
  return (
    <Logged>
      {(log) => (
        <SecondSendForm
          at={at}
          opening={opening}
          save={async (form) => {
            log("setSecondSendNow")(Object.fromEntries(form));
            return { ok: true as const };
          }}
        />
      )}
    </Logged>
  );
}

"use client";

// OptOutForm's example that logs what it records (OptOutForm.gallery.tsx).
import { Logged } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import { CONSENTS } from "@/lib/supporters/contact-permissions";
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { optOutChoices } from "@/lib/supporters/opt-out-choices";
import OptOutForm from "./OptOutForm";

/** Unsubscribe them, for a supporter with an address and a number. */
export function OptOutFormExample({ opened = false }: { opened?: boolean }) {
  const choices = optOutChoices(
    [
      ...CONSENTS.map((c) => ({
        address: c.way === "email" ? "jane.smith@example.com" : "+447700900123",
        channel: c.way === "email" ? ("email" as const) : ("phone" as const),
        topic: c.topic,
        way: c.way,
        send: "yes" as const,
      })),
    ],
    DEFAULT_ORGANISATION.consent,
  );
  return (
    <Logged>
      {(log) => (
        <OptOutForm
          supporterId={1}
          choices={choices}
          record={(form) => {
            log("record")(form);
            return Promise.resolve({ ok: true, already: false });
          }}
          opened={opened}
        />
      )}
    </Logged>
  );
}

"use client";

// ConferenceForm's example, which logs what Save sends (Conferences.gallery.tsx).
import type { EditableConference, EventChoice } from "@/lib/conferences/records.server";
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import ConferenceForm from "./ConferenceForm";

/** The form for `conference`, or a new one, offering `events`; its action logged. */
export function ConferenceFormExample({
  conference,
  events,
}: {
  conference: EditableConference | null;
  events: EventChoice[];
}) {
  return (
    <Logged>
      {(log) => (
        <ConferenceForm
          conference={conference}
          events={events}
          save={async (form) => {
            log("save")(form);
            return { ok: true as const };
          }}
        />
      )}
    </Logged>
  );
}

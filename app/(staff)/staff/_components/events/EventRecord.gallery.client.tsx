"use client";

// EventRecord's example whose Edit logs what its form does (EventRecord.gallery.tsx).
import type { ComponentProps } from "react";
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import { cornerActionClass } from "../ui/CornerActions";
import { EventEdit, EventsEditing } from "./EventEdit";
import EventRecord from "./EventRecord";
import { exampleStaff } from "./EventsTable.examples";

/** An event's page, its Edit at the band's top right; saving its form is logged, and says it emailed no one. */
export function EventRecordExample(props: Omit<ComponentProps<typeof EventRecord>, "edit">) {
  return (
    <Logged>
      {(log) => (
        <EventsEditing>
          <EventRecord
            {...props}
            edit={
              <EventEdit
                event={props.event}
                staff={exampleStaff}
                trigger={cornerActionClass}
                save={async (form) => {
                  log("save")(form);
                  return { ok: true, emailed: [], owner: null };
                }}
              />
            }
          />
        </EventsEditing>
      )}
    </Logged>
  );
}

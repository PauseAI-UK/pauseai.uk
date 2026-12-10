"use client";

// EventsTable's example that logs what its edit form does (EventsTable.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import EventsTable from "./EventsTable";
import { exampleEventsNow, exampleEventsTab, exampleStaff } from "./EventsTable.examples";

/**
 * The events page's table, on a tab, with a search or filters as typed,
 * (`params`), and its hosts; saving an event's edit form is logged, and with
 * `emailed`, says it emailed the owner chosen and Joseph, the owner before.
 */
export function EventsTableExample({
  params = {},
  emailed = false,
}: {
  params?: Parameters<typeof exampleEventsTab>[0];
  emailed?: boolean;
}) {
  const { search, found } = exampleEventsTab(params);
  return (
    <Logged>
      {(log) => (
        <EventsTable
          organisation={DEFAULT_ORGANISATION}
          found={found}
          search={search}
          staff={exampleStaff}
          now={exampleEventsNow}
          save={async (form) => {
            log("save")(form);
            const chosen = String(form.get("owner"));
            return emailed
              ? { ok: true, emailed: [chosen, "joseph@pauseai.uk"], owner: chosen }
              : { ok: true, emailed: [], owner: null };
          }}
        />
      )}
    </Logged>
  );
}

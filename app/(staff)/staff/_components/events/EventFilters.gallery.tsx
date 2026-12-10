// EventFilters in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff mailings
// and events group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-mailings-events.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import EventFilters from "./EventFilters";
import { exampleEventsTab, exampleStaff } from "./EventsTable.examples";

export const eventFiltersGallery: Example[] = [
  {
    name: "EventFilters",
    file: "app/(staff)/staff/_components/events/EventFilters.tsx",
    variants: [
      {
        label: "A search typed, a tag, not online, with no owner, and taken off Luma",
        render: () => (
          <StaffPage as="div">
            <EventFilters
              organisation={DEFAULT_ORGANISATION}
              search={
                exampleEventsTab({ q: "social", tag: ["Big events", "!Online"], owner: "none", mark: "removed" }).search
              }
              choices={{
                staff: exampleStaff,
                tags: ["Big events", "London", "Online"],
              }}
            />
          </StaffPage>
        ),
      },
    ],
  },
];

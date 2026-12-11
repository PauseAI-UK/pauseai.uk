// EventRecord in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff mailings
// and events group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-mailings-events.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { EmailGoingExample } from "../broadcasts/BroadcastSupporters.gallery.client";
import StaffPage from "../ui/StaffPage";
import { EventRecordExample } from "./EventRecord.gallery.client";
import { exampleCounts, exampleGuests, exampleGuestsAnsweringNothing, exampleQuestions } from "./EventRecord.examples";
import { exampleEvents, exampleEventsNow } from "./EventsTable.examples";

const protest = exampleEvents.find((event) => event.id === "evt-protest")!;
const removed = exampleEvents.find((event) => event.id === "evt-social")!;

export const eventRecordGallery: Example[] = [
  {
    name: "EventRecord",
    file: "app/(staff)/staff/_components/events/EventRecord.tsx",
    variants: [
      {
        label:
          "Its guests, one of each status, some with a postcode, an address, a phone or the link they came by, and the questions it asks on Luma, folded at its foot",
        render: () => (
          <StaffPage as="div">
            <EventRecordExample
              organisation={DEFAULT_ORGANISATION}
              event={{ ...protest, customQuestions: true }}
              questions={exampleQuestions}
              guests={exampleGuests}
              counts={exampleCounts(exampleGuests)}
              now={exampleEventsNow}
              broadcast={<EmailGoingExample />}
            />
          </StaffPage>
        ),
      },
      {
        label: "An event that asks no questions on Luma: no fold of them, and no postcode, address, phone or Came from",
        render: () => (
          <StaffPage as="div">
            <EventRecordExample
              organisation={DEFAULT_ORGANISATION}
              event={protest}
              questions={[]}
              guests={exampleGuestsAnsweringNothing}
              counts={exampleCounts(exampleGuestsAnsweringNothing)}
              now={exampleEventsNow}
              broadcast={<EmailGoingExample />}
            />
          </StaffPage>
        ),
      },
      {
        label: "Taken off Luma, with no owner, no Google Doc and no one registered",
        render: () => (
          <StaffPage as="div">
            <EventRecordExample
              organisation={DEFAULT_ORGANISATION}
              event={removed}
              questions={[]}
              guests={[]}
              counts={exampleCounts([])}
              now={exampleEventsNow}
              broadcast={null}
            />
          </StaffPage>
        ),
      },
    ],
  },
];

// EventsTable in the component gallery (app/(tools)/gallery/), in the staff mailings
// and events group (app/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import { eventsCopy } from "./copy";
import PageHead from "../ui/PageHead";
import StaffPage from "../ui/StaffPage";
import {
  Doc,
  EventGroups,
  EventMarks,
  EventName,
  EventsIntro,
  EventTabs,
  Hosts,
  Missing,
  Owner,
  Place,
} from "./EventsTable";
import { exampleEvents, exampleEventsTab } from "./EventsTable.examples";
import { EventsTableExample } from "./EventsTable.gallery.client";

export const eventsTableGallery: Example[] = [
  {
    name: "EventsTable",
    file: "app/(staff)/staff/_components/events/EventsTable.tsx",
    variants: [
      {
        label:
          "Future: one with its Google Doc and three hosts, one linked, one not and one with no name; one with no owner or doc, in red",
        render: () => (
          <StaffPage as="div">
            <EventsTableExample />
          </StaffPage>
        ),
      },
      {
        label: "Past, latest first: one with no owner or doc, said only, and one taken off Luma",
        render: () => (
          <StaffPage as="div">
            <EventsTableExample params={{ when: "past" }} />
          </StaffPage>
        ),
      },
      {
        label: "Past, sorted by how many are going",
        render: () => (
          <StaffPage as="div">
            <EventsTableExample params={{ when: "past", sort: "going", dir: "desc" }} />
          </StaffPage>
        ),
      },
      {
        label: "Searched by a host's email, whose address isn't shown",
        render: () => (
          <StaffPage as="div">
            <EventsTableExample params={{ q: "john.smith@example" }} />
          </StaffPage>
        ),
      },
      {
        label: "Without the supporters permission: no hosts",
        render: () => (
          <StaffPage as="div">
            <EventsTableExample hosts={false} />
          </StaffPage>
        ),
      },
      {
        label: "Filters that find none",
        render: () => (
          <StaffPage as="div">
            <EventsTableExample params={{ q: "nothing like this" }} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "EventTabs",
    file: "app/(staff)/staff/_components/events/EventsTable.tsx",
    variants: [
      {
        label: "On Past, with a filter on, which Future keeps too",
        render: () => (
          <StaffPage as="div">
            <EventTabs search={exampleEventsTab({ when: "past", tag: "London" }).search} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "EventGroups",
    file: "app/(staff)/staff/_components/events/EventsTable.tsx",
    variants: [
      {
        label: "As a table",
        render: () => (
          <StaffPage as="div">
            <EventGroups search={exampleEventsTab().search} />
          </StaffPage>
        ),
      },
      {
        label: "In lists by owner",
        render: () => (
          <StaffPage as="div">
            <EventGroups search={exampleEventsTab({ group: "owner" }).search} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "Missing",
    file: "app/(staff)/staff/_components/events/EventsTable.tsx",
    variants: [
      {
        label: "What an event to come lacks: an error",
        render: () => (
          <StaffPage as="div">
            <Missing needed>{eventsCopy.events.noOwner}</Missing>
          </StaffPage>
        ),
      },
      {
        label: "What an event past lacks: only said",
        render: () => (
          <StaffPage as="div">
            <Missing needed={false}>{eventsCopy.events.noOwner}</Missing>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "EventsIntro",
    file: "app/(staff)/staff/_components/events/EventsTable.tsx",
    variants: [
      {
        label: "Under the events page's title: what it lists, with our Luma calendar linked",
        render: () => (
          <StaffPage as="div">
            <PageHead intro={<EventsIntro />}>Events</PageHead>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "EventMarks",
    file: "app/(staff)/staff/_components/events/EventsTable.tsx",
    variants: [
      {
        label: "A big event, private, its guests needing approval",
        render: () => (
          <StaffPage as="div">
            <EventMarks
              event={{ removed: false, tags: ["Big events", "London"], visibility: "private", requireApproval: true }}
            />
          </StaffPage>
        ),
      },
      {
        label: "For members only, and taken off Luma",
        render: () => (
          <StaffPage as="div">
            <EventMarks event={{ removed: true, tags: [], visibility: "members-only", requireApproval: false }} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "EventName",
    file: "app/(staff)/staff/_components/events/EventsTable.tsx",
    variants: [
      {
        label: "Its name, leading to its page, with its marks",
        render: () => (
          <StaffPage as="div">
            <EventName event={exampleEvents[1]} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "Place",
    file: "app/(staff)/staff/_components/events/EventsTable.tsx",
    variants: [
      {
        label: "A city its local group's tag doesn't name, the group after it",
        render: () => (
          <StaffPage as="div">
            <Place
              event={{ name: "Leafleting", city: "Bristol", tags: ["West of England"], locationType: "offline" }}
              needed
            />
          </StaffPage>
        ),
      },
      {
        label: "A local group's call online",
        render: () => (
          <StaffPage as="div">
            <Place event={{ name: "Call", city: null, tags: ["Online", "Scotland"], locationType: "meet" }} needed />
          </StaffPage>
        ),
      },
      {
        label: "No tag, on an event to come: an error",
        render: () => (
          <StaffPage as="div">
            <Place event={{ name: "Stall", city: "Norwich", tags: [], locationType: "offline" }} needed />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "Owner",
    file: "app/(staff)/staff/_components/events/EventsTable.tsx",
    variants: [
      {
        label: "Its owner, by their address",
        render: () => (
          <StaffPage as="div">
            <Owner owner="joseph@pauseai.uk" needed />
          </StaffPage>
        ),
      },
      {
        label: "None, on an event to come: an error",
        render: () => (
          <StaffPage as="div">
            <Owner owner={null} needed />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "Hosts",
    file: "app/(staff)/staff/_components/events/EventsTable.tsx",
    variants: [
      {
        label: "One linked to their supporter, one not, and one with no name on Luma",
        render: () => (
          <StaffPage as="div">
            <Hosts
              hosts={[
                { name: "Jane Smith", supporterId: 12 },
                { name: "John Smith", supporterId: null },
                { name: "", supporterId: 14 },
              ]}
            />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "Doc",
    file: "app/(staff)/staff/_components/events/EventsTable.tsx",
    variants: [
      {
        label: "Its Google Doc, linked",
        render: () => (
          <StaffPage as="div">
            <Doc doc="https://docs.google.com/document/d/example-protest-plan/edit" />
          </StaffPage>
        ),
      },
      {
        label: "None: a dash",
        render: () => (
          <StaffPage as="div">
            <Doc doc={null} />
          </StaffPage>
        ),
      },
    ],
  },
];

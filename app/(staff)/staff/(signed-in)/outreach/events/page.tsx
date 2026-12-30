import type { Metadata } from "next";
import { eventsPage } from "@/lib/events/list-page.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { stripsOnPage } from "@/lib/notifications/records.server";
import { eventUntagged } from "@/lib/events/tag-notifications.server";
import type { EventsSearch } from "@/lib/events/list-search";
import { type ParamValue } from "@/lib/list-params";
import { saveEventNow } from "../../../_components/events/actions";
import { deleteFilter, renameFilter, saveFilter, updateFilter } from "../../../saved-filter-actions";
import { openSavedList } from "@/lib/server/saved-lists.server";
import { eventsSavedList } from "../../../_components/events/saved-list.server";
import EventFilters, { eventWords } from "../../../_components/events/EventFilters";
import { EventsList } from "../../../_components/events/EventColumns";
import { EventsIntro, EventTabs } from "../../../_components/events/EventsTable";
import PageStrips from "../../../_components/oversight/PageStrips";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { eventsCopy } from "@/lib/events/copy";

type Params = Partial<EventsSearch> & { view?: ParamValue };
type Props = { searchParams: Promise<Params> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  await requireStaff("outreach/events");
  const list = await openSavedList(eventsSavedList, await searchParams);
  return { title: await list.title(async (search) => eventWords(search, await eventsPage(search.filter))) };
}

/**
 * Under what waits on the events for someone, our events, to come or past,
 * filtered, in a table or in lists by owner or by tag, each with its owner
 * and Google Doc, and its hosts.
 */
export default async function EventsPage({ searchParams }: Props) {
  const { organisation } = await requireStaff("outreach/events");
  const {
    saved,
    search: { filter, ...search },
  } = await openSavedList(eventsSavedList, await searchParams);
  const { events, total, pages, removed, staff, tags, now } = await eventsPage(filter);
  return (
    <Page
      kind="list"
      head={<PageHead intro={<EventsIntro organisation={organisation} />}>{eventsCopy.events.title}</PageHead>}
      strips={<PageStrips shown={stripsOnPage("outreach/events", [eventUntagged])} />}
    >
      <EventTabs search={search} />
      <EventFilters
        organisation={organisation}
        search={search}
        choices={{ staff, tags }}
        saved={{
          state: saved,
          actions: { save: saveFilter, update: updateFilter, rename: renameFilter, remove: deleteFilter },
        }}
      />
      <EventsList
        organisation={organisation}
        found={{ events, total, pages, removed }}
        search={search}
        staff={staff}
        now={now}
        save={saveEventNow}
      />
    </Page>
  );
}

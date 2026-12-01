import type { Metadata } from "next";
import { eventsPage } from "@/lib/events/list-page.server";
import { canSeeSupporters, requireStaff } from "@/lib/accounts/auth.server";
import { stripsOf } from "@/lib/email/notify.server";
import { eventUntagged } from "@/lib/events/tag-notifications.server";
import type { EventsSearch } from "@/lib/events/list-search";
import { type ParamValue } from "@/lib/list-params";
import { saveEventNow } from "../../_components/events/actions";
import { deleteFilter, renameFilter, saveFilter, updateFilter } from "../../saved-filter-actions";
import { openSavedList } from "../../saved-lists.server";
import EventFilters, { eventWords } from "../../_components/events/EventFilters";
import { EventsList } from "../../_components/events/EventColumns";
import { EventsIntro, EventTabs } from "../../_components/events/EventsTable";
import { dismissNotificationNow } from "../../_components/oversight/actions";
import NotificationStrips from "../../_components/email/NotificationStrips";
import Page from "../../_components/ui/Page";
import PageHead from "../../_components/ui/PageHead";
import { eventsCopy } from "@/lib/events/copy";

type Params = Partial<EventsSearch> & { view?: ParamValue };
type Props = { searchParams: Promise<Params> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const hosts = canSeeSupporters(await requireStaff());
  const list = await openSavedList("events", await searchParams);
  return { title: await list.title(async (search) => eventWords(search, await eventsPage(search.filter, hosts))) };
}

/**
 * What waits on the events for someone, then our events, to come or past,
 * filtered, in a table or in lists by owner or by tag, each with its owner
 * and Google Doc, and its hosts for those who see supporters.
 */
export default async function EventsPage({ searchParams }: Props) {
  const you = await requireStaff();
  const hosts = canSeeSupporters(you);
  const strips = await stripsOf([eventUntagged], you.email);
  const {
    saved,
    search: { filter, ...search },
  } = await openSavedList("events", await searchParams);
  const { events, total, pages, removed, staff, tags, cities, now } = await eventsPage(filter, hosts);
  return (
    <Page kind="list">
      <PageHead intro={<EventsIntro />}>{eventsCopy.events.title}</PageHead>
      <NotificationStrips strips={strips} dismiss={dismissNotificationNow} />
      <EventTabs search={search} />
      <EventFilters
        search={search}
        choices={{ staff, tags, cities }}
        saved={{
          state: saved,
          actions: { save: saveFilter, update: updateFilter, rename: renameFilter, remove: deleteFilter },
        }}
      />
      <EventsList
        found={{ events, total, pages, removed }}
        search={search}
        staff={staff}
        now={now}
        save={saveEventNow}
        hosts={hosts}
      />
    </Page>
  );
}

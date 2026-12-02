import { daysSpanned } from "@/lib/conferences/conferences";
import type { ConferenceSummary } from "@/lib/conferences/records.server";
import Empty from "../ui/Empty";
import ListFrame, { type ListColumn } from "../ui/ListFrame";
import StaffLink from "../ui/StaffLink";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conferences;

/** A conference's page on the staff site. */
export function conferenceHref(slug: string): string {
  return `/staff/conferences/${slug}`;
}

/**
 * The conferences' columns, in the order of something that happens on a
 * day (docs/style-guide.md, "Lists"): the days its events span, or that it
 * has none yet; its name, leading to its page; and how many events it has.
 */
const columns: ListColumn<ConferenceSummary>[] = [
  {
    key: "when",
    label: copy.columns.when,
    short: true,
    cell: (conference) =>
      conference.firstStart && conference.lastStart ? (
        daysSpanned(conference.firstStart, conference.lastStart)
      ) : (
        <Empty inline>{copy.noEvents}</Empty>
      ),
  },
  {
    key: "name",
    label: copy.columns.name,
    words: "name",
    cell: (conference) => <StaffLink href={conferenceHref(conference.slug)}>{conference.name}</StaffLink>,
  },
  { key: "events", label: copy.columns.events, short: true, cell: (conference) => conference.events },
];

/** Every conference, in the list frame, a row each; with none, the frame saying so. */
export default function ConferencesList({ conferences }: { conferences: ConferenceSummary[] }) {
  return (
    <ListFrame
      count={copy.total(conferences.length)}
      total={conferences.length}
      page={1}
      pages={1}
      pageSize={conferences.length}
      columns={columns}
      rows={conferences}
      rowKey={(conference) => conference.slug}
      empty={copy.none}
    />
  );
}

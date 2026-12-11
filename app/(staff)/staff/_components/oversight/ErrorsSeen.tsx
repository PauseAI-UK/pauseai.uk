import type { Organisation } from "@/lib/organisations";
import { filtersPath, pageParam } from "@/lib/list-params";
import type { ErrorSeen } from "@/lib/oversight/errors-list.server";
import { ERRORS_LIST } from "@/lib/oversight/list-search";
import { staffTime } from "@/lib/staff-time";
import ListFrame, { type ListColumn } from "../ui/ListFrame";
import PageHead from "../ui/PageHead";
import StaffLink from "../ui/StaffLink";
import StaffMember from "../ui/StaffMember";
import Tabs from "../ui/Tabs";
import { shellCopy } from "../shell/copy";
import { oversightCopy } from "@/lib/oversight/copy";

const PATH = ERRORS_LIST.path;
const copy = oversightCopy.errorsSeen;

const columns = (organisation: Organisation): ListColumn<ErrorSeen>[] => [
  { key: "last", label: copy.columns.last, short: true, cell: (error) => staffTime(error.lastSeen, organisation) },
  {
    key: "what",
    label: copy.columns.what,
    words: "line",
    cell: (error) => <StaffLink href={`${PATH}/${error.id}`}>{error.words}</StaffLink>,
  },
  { key: "kind", label: copy.columns.kind, cell: (error) => copy.kinds[error.kind] },
  { key: "page", label: copy.columns.page, cell: (error) => error.route },
  { key: "first", label: copy.columns.first, short: true, cell: (error) => staffTime(error.firstSeen, organisation) },
  { key: "count", label: copy.columns.count, short: true, cell: (error) => error.count },
];

/** The Done tab's: who marked each done, and when, after the rest. */
const doneColumns = (organisation: Organisation): ListColumn<ErrorSeen>[] => [
  ...columns(organisation),
  { key: "doneBy", label: copy.columns.doneBy, cell: (error) => <StaffMember email={error.doneBy!} /> },
  { key: "doneAt", label: copy.columns.doneAt, short: true, cell: (error) => staffTime(error.doneAt!, organisation) },
];

/**
 * What has gone wrong on the site outside a job's run, for admins
 * (lib/oversight/errors-seen.server.ts): in two tabs, those to do and those marked
 * done (`done`), a row for each error, the one seen most recently first,
 * its words leading to its own page.
 */
export default function ErrorsSeen({
  done,
  errors,
  total,
  pages,
  page,
  pageSize,
  organisation,
}: {
  done: boolean;
  errors: ErrorSeen[];
  total: number;
  pages: number;
  page: number;
  pageSize: number;
  organisation: Organisation;
}) {
  const tab = { done: done ? "yes" : "" };
  return (
    <>
      <PageHead intro={copy.intro}>{shellCopy.nav.parts["admin/errors"]}</PageHead>
      <Tabs
        label={copy.tabs.label}
        current={done ? "done" : "toDo"}
        tabs={[
          { key: "toDo", label: copy.tabs.toDo, href: PATH },
          { key: "done", label: copy.tabs.done, href: filtersPath(PATH, { done: "yes" }) },
        ]}
      />
      <ListFrame
        count={copy.total(total)}
        total={total}
        page={page}
        pages={pages}
        pageSize={pageSize}
        href={(n) => filtersPath(PATH, tab, pageParam(n))}
        columns={done ? doneColumns(organisation) : columns(organisation)}
        rows={errors}
        rowKey={(error) => error.id}
        empty={done ? copy.noneDone : copy.none}
      />
    </>
  );
}

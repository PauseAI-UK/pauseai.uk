import { clearedPath } from "@/lib/staff-lists";
import { AUDIT_LOG_LIST, type ChangeSort } from "@/lib/oversight/list-search";
import type { ChangesSearch } from "@/lib/oversight/list-search";
import { filtersPath, pageParam, type Params } from "@/lib/list-params";
import { sortHref } from "@/lib/staff-sort";
import { staffClock, staffDate } from "@/lib/staff-time";
import type { ChangesPage, LoggedChange } from "@/lib/oversight/audit-log.server";
import AuditDetail from "./AuditDetail";
import { LoggedJson } from "../ui/Logged";
import SortHeading from "../ui/SortHeading";
import StaffMember from "../ui/StaffMember";
import { staffMemberText } from "@/lib/staff-member";
import ListFrame, { type ListColumn } from "../ui/ListFrame";
import Withheld from "../ui/Withheld";
import styles from "./ChangesTable.module.css";
import { oversightCopy } from "@/lib/oversight/copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";

const copy = oversightCopy.changes;
const PATH = "/staff/audit-log";

/**
 * The audit log's columns: the day and time; who; what; the details, in
 * words; and at the right, a button that opens the details as logged,
 * which a download has in place of the words.
 */
export function changeColumns(): ListColumn<LoggedChange>[] {
  return [
    { key: "day", label: copy.day, short: true, text: (c) => c.at, cell: (c) => staffDate(c.at) },
    { key: "at", label: copy.at, short: true, cell: (c) => staffClock(c.at) },
    {
      key: "actor",
      label: copy.actor,
      text: (c) => staffMemberText(c.actor),
      cell: (c) => <StaffMember email={c.actor} />,
    },
    { key: "action", label: copy.action, words: "name", text: (c) => c.action, cell: (c) => c.action },
    { key: "details", label: copy.details, cell: (c) => <AuditDetail change={c} /> },
    {
      key: "json",
      label: staffVocabulary.logged.json,
      heading: (
        <th key="json">
          <span className={styles.hidden}>{staffVocabulary.logged.json}</span>
        </th>
      ),
      text: (c) => JSON.stringify(c.details),
      cell: (c) => <LoggedJson id={`json-${c.id}`} details={c.details} />,
    },
  ];
}

/** What the log's URL says but its page: its filters and sort. */
export function changeFiltersOf(search: ChangesSearch): Params {
  const { page, filter, ...kept } = search as ChangesSearch & { filter?: unknown };
  void page;
  void filter;
  return kept;
}

/**
 * The log of who changed what, in the list frame: how many, its downloads of
 * what the filters find, in the order chosen, a page of it and the way through
 * the pages. The date, who and what sort it, newest first unless another is chosen.
 */
export default function ChangesTable({
  log,
  search,
  page,
  supporters = true,
}: {
  log: ChangesPage;
  search: ChangesSearch;
  page: number;
  /** Whether they may see entries about supporters; if not, it says they're left out. */
  supporters?: boolean;
}) {
  const kept = changeFiltersOf(search);
  const current = AUDIT_LOG_LIST.sort(search);
  const columns = changeColumns().map((column) =>
    column.key in AUDIT_LOG_LIST.columns
      ? {
          ...column,
          heading: (
            <SortHeading
              key={column.key}
              sortKey={column.key as ChangeSort}
              current={current}
              href={sortHref(AUDIT_LOG_LIST.path, kept, AUDIT_LOG_LIST.columns, current, column.key as ChangeSort)}
            >
              {column.label}
            </SortHeading>
          ),
        }
      : column,
  );
  return (
    <>
      {!supporters && (
        <p>
          <Withheld>{copy.withheld}</Withheld>
        </p>
      )}
      <ListFrame
        count={copy.total(log.total)}
        total={log.total}
        page={page}
        pages={log.pages}
        pageSize={log.pageSize}
        href={(n) => filtersPath(PATH, kept, pageParam(n))}
        download={(format) => filtersPath(`${PATH}/download`, { format, ...kept, saved: "" })}
        columns={columns}
        rows={log.changes}
        rowKey={(c) => c.id}
        empty={copy.none}
        clear={clearedPath(AUDIT_LOG_LIST, search)}
      />
    </>
  );
}

import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";
import Table from "@/components/ui/Table";
import { Muted } from "@/components/ui/Text";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { pageRange, type DownloadColumn, type DownloadFormat } from "@/lib/staff-list";
import StaffLink from "./StaffLink";
import DownloadMenu from "./DownloadMenu";
import Empty from "./Empty";
import styles from "./ListFrame.module.css";

/**
 * A column of a staff list: its heading, its cell, and its value in a
 * download (lib/staff-list.ts). `heading` is its own <th>, such as a
 * SortHeading, in place of the label's. A `short` column's cells never
 * wrap, so the long ones take the room left. A column of `words` wraps,
 * but keeps room for a few of them on a line however narrow the window: a
 * "name" (a person's, a place's) or a "line" (a subject, a title, a
 * sentence). An `end` column, a row's buttons, sits at the right edge,
 * and stays at the window's while a table too wide for it scrolls. A
 * `breakOnce` column's heading breaks after its first word only
 * (brokenOnce). Columns side by side with the same `group` are headed
 * together by its name, or the first's `groupHeading` (its name with an
 * icon, say), over their own headings. A column's `total` is
 * its cell in a row under the headings that sums up the whole list, not
 * just the page shown, such as how many are going to an event.
 */
export type ListColumn<Row> = DownloadColumn<Row> & {
  cell: (row: Row) => ReactNode;
  heading?: ReactNode;
  group?: string;
  groupHeading?: ReactNode;
  total?: ReactNode;
  short?: boolean;
  words?: "name" | "line";
  end?: boolean;
  breakOnce?: boolean;
  className?: string;
};

/**
 * A heading's words, broken after the first and nowhere else: the rest,
 * and `after` them a sort's arrow, stay on one line ("Emails", then "from
 * them ▼"). For a column only as wide as its heading, such as a count's,
 * which in a table squeezed for room would break at every word.
 */
export function brokenOnce(label: string, after?: ReactNode) {
  const [first, ...rest] = label.split(" ");
  return (
    <>
      {first}{" "}
      <span className={styles.together}>
        {rest.join(" ")}
        {after}
      </span>
    </>
  );
}

/** A run of columns side by side with the same group, or none: what heads it, and how many columns it spans. */
type Run = { key: string; group?: string; heading: ReactNode; span: number };

/** The runs of columns side by side with the same group, or none, each headed by its first column's group. */
function runs<Row>(columns: ListColumn<Row>[]): Run[] {
  const all: Run[] = [];
  for (const column of columns) {
    const last = all[all.length - 1];
    if (last && last.group === column.group) last.span += 1;
    else all.push({ key: column.key, group: column.group, heading: column.groupHeading ?? column.group, span: 1 });
  }
  return all;
}

/**
 * Rows as a striped table, a column each; `align="middle"` when its rows
 * hold buttons (docs/style-guide.md, "Tables"). With no rows, `none` is
 * its one row, across every column, under the headings. Columns with a
 * `group` have its name over their headings, and a line down the table
 * marks where each run of columns, grouped or not, starts. Columns with a
 * `total` have a row of them under the headings.
 */
export function ListTable<Row>({
  columns,
  rows,
  rowKey,
  align,
  none,
}: {
  columns: ListColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string | number;
  align?: "top" | "middle";
  none?: ReactNode;
}) {
  const cellClass = (column: ListColumn<Row>) =>
    [column.short && styles.short, column.words && styles[column.words], column.end && styles.end, column.className]
      .filter(Boolean)
      .join(" ") || undefined;
  const grouped = columns.some((column) => column.group);
  const totalled = columns.some((column) => column.total !== undefined);
  const groups = runs(columns);
  return (
    <Table align={align}>
      {grouped && groups.map(({ key, span }) => <colgroup key={key} span={span} className={styles.run} />)}
      <thead>
        {grouped && (
          <tr>
            {groups.map(({ key, group, heading, span }) =>
              group ? (
                <th key={key} colSpan={span} scope="colgroup" className={styles.group}>
                  {heading}
                </th>
              ) : (
                <td key={key} colSpan={span} className={styles.ungrouped} />
              ),
            )}
          </tr>
        )}
        <tr>
          {columns.map(
            (column) =>
              column.heading ?? (
                <th key={column.key} className={column.end ? styles.end : undefined}>
                  {column.breakOnce ? brokenOnce(column.label) : column.label}
                </th>
              ),
          )}
        </tr>
        {totalled && (
          <tr className={styles.totals}>
            {columns.map((column) => (
              <td key={column.key} className={cellClass(column)}>
                {column.total}
              </td>
            ))}
          </tr>
        )}
      </thead>
      <tbody>
        {rows.length === 0 && none && (
          <tr>
            <td colSpan={columns.length}>{none}</td>
          </tr>
        )}
        {rows.map((row) => (
          <tr key={rowKey(row)}>
            {columns.map((column) => (
              <td key={column.key} className={cellClass(column)}>
                {column.cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/** Under a list of more than one page: Previous, the pages, Next; on a phone, "Page 6 of 50" for the pages. */
function Paging({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  const copy = staffVocabulary.paging;
  return (
    <nav aria-label={copy.label} className={styles.pages}>
      {page > 1 && (
        <StaffLink
          className={buttonClass({ variant: "ghost", size: "small", fit: true })}
          href={href(page - 1)}
          rel="prev"
        >
          {copy.previous}
        </StaffLink>
      )}
      <ol className={styles.numbers}>
        {pageRange(page, pages).map((n, i) =>
          n === "gap" ? (
            <li key={`gap-${i}`} aria-hidden="true" className={styles.gap}>
              …
            </li>
          ) : (
            <li key={n}>
              {n === page ? (
                <span aria-current="page" aria-label={copy.page(n)} className={styles.current}>
                  {n}
                </span>
              ) : (
                <StaffLink href={href(n)} aria-label={copy.page(n)} className={styles.number}>
                  {n}
                </StaffLink>
              )}
            </li>
          ),
        )}
      </ol>
      <span className={styles.of}>{copy.of(page, pages)}</span>
      {page < pages && (
        <StaffLink
          className={buttonClass({ variant: "ghost", size: "small", fit: true })}
          href={href(page + 1)}
          rel="next"
        >
          {copy.next}
        </StaffLink>
      )}
    </nav>
  );
}

/** The rows a page of a list shows, from 1: its first and last. */
function shownRange(page: number, pageSize: number, shown: number): { from: number; to: number } {
  const from = (page - 1) * pageSize + 1;
  return { from, to: from + shown - 1 };
}

/**
 * The title of a card that holds a list and says how many it has, such as
 * "Sign-ups (106)", which its ListFrame then leaves out: the `title`, and
 * after it on the same line, lighter, which rows this page shows, when
 * there's more than one page.
 */
export function ListTitle({
  title,
  page,
  pages,
  pageSize,
  shown,
}: {
  title: ReactNode;
  page: number;
  pages: number;
  pageSize: number;
  /** How many rows this page has. */
  shown: number;
}) {
  const { from, to } = shownRange(page, pageSize, shown);
  return (
    <>
      {title}
      {pages > 1 && <span className={styles.titleShowing}> {staffVocabulary.lists.showing(from, to)}</span>}
    </>
  );
}

type Props<Row> = {
  /** How many the list has, in words: "250 politicians"; none for a list whose card's title says it (ListTitle), which says which rows it shows too. */
  count?: string;
  total: number;
  /** This page, from 1, of `pages`, each `pageSize` rows. */
  page: number;
  pages: number;
  pageSize: number;
  /** The list's URL at another page; a list of one page needs none. */
  href?: (page: number) => string;
  /** The URL of every row the list's filters find, in a format; none for a list with no downloads. */
  download?: (format: DownloadFormat) => string;
  /** Buttons for what can be done with every row the filters find, before Download. */
  actions?: ReactNode;
  /** "middle" when its rows hold buttons. */
  align?: "top" | "middle";
  /** The formats it offers: a spreadsheet's and JSON, and vCards for a list of people. */
  formats?: DownloadFormat[];
  columns: ListColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string | number;
  /** What a list with nothing in it says, in the row under its headings. */
  empty: ReactNode;
  /** The list's URL with its search and filters off, while any is on: the way out of a list they've emptied. */
  clear?: string;
};

/**
 * Every staff list (docs/style-guide.md, "Lists"): over the table, how
 * many and which of them this page shows, any actions on them, and a
 * Download button whose menu has each format of every page; the striped table; and under it, which rows these are and the way
 * to the other pages. It's as wide as the window, past the content's
 * width, so a wide table wraps less. A list with nothing in it keeps its
 * frame, so the page doesn't change shape: how many, the headings, and
 * under them one row saying so, with Clear filters when filters emptied it.
 */
export default function ListFrame<Row>({
  count,
  total,
  page,
  pages,
  pageSize,
  href,
  download,
  actions,
  formats,
  columns,
  rows,
  rowKey,
  empty,
  clear,
  align,
}: Props<Row>) {
  if (total === 0) {
    return (
      <div className={styles.frame}>
        <div className={styles.bar}>
          <p className={styles.count}>
            <strong>{count}</strong>
          </p>
        </div>
        <ListTable
          columns={columns}
          rows={[]}
          rowKey={rowKey}
          none={
            <span className={styles.none}>
              <Empty inline>{empty}</Empty>
              {clear && <StaffLink href={clear}>{staffVocabulary.resetFilters}</StaffLink>}
            </span>
          }
        />
      </div>
    );
  }
  const copy = staffVocabulary.lists;
  const { from, to } = shownRange(page, pageSize, rows.length);
  return (
    <div className={styles.frame}>
      {(count || actions || download) && (
        <div className={styles.bar}>
          <p className={styles.count}>
            {count && <strong>{count}</strong>}
            {count && pages > 1 && <Muted> · {copy.showing(from, to)}</Muted>}
          </p>
          <div className={styles.actions}>
            {actions}
            {download && <DownloadMenu download={download} formats={formats} />}
          </div>
        </div>
      )}
      <ListTable columns={columns} rows={rows} rowKey={rowKey} align={align} />
      {pages > 1 && href && (
        <div className={styles.under}>
          <Muted>{staffVocabulary.paging.range(from, to, total)}</Muted>
          <Paging page={page} pages={pages} href={href} />
        </div>
      )}
    </div>
  );
}

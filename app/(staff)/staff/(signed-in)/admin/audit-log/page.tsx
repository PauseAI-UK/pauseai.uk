import type { Metadata } from "next";
import { changeChoices, recentChanges } from "@/lib/oversight/audit-log.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import type { ChangesSearch } from "@/lib/oversight/list-search";
import { type ParamValue } from "@/lib/list-params";
import { deleteFilter, renameFilter, saveFilter, updateFilter } from "../../../saved-filter-actions";
import ChangesFilters, { changeWords } from "../../../_components/oversight/ChangesFilters";
import ChangesTable from "../../../_components/oversight/ChangesTable";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { openSavedList } from "@/lib/server/saved-lists.server";
import { auditLogSavedList } from "../../../_components/oversight/saved-list.server";
import { oversightCopy } from "@/lib/oversight/copy";

type Props = { searchParams: Promise<Partial<Record<keyof ChangesSearch, ParamValue>>> };

/** The log's title, with its filters. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  await requireStaff("admin/audit-log");
  return { title: await (await openSavedList(auditLogSavedList, await searchParams)).title(changeWords) };
}

/** The log, filtered, for admins, who see every entry. */
export default async function ChangesPage({ searchParams }: Props) {
  const { organisation } = await requireStaff("admin/audit-log");
  const {
    saved,
    search: { filter, ...search },
  } = await openSavedList(auditLogSavedList, await searchParams);
  const [log, choices] = await Promise.all([recentChanges(filter), changeChoices()]);
  return (
    <Page kind="list">
      <PageHead intro={oversightCopy.changes.intro}>{oversightCopy.changes.title}</PageHead>
      <ChangesFilters
        organisation={organisation}
        search={search}
        choices={choices}
        saved={saved}
        actions={{ save: saveFilter, update: updateFilter, rename: renameFilter, remove: deleteFilter }}
      />
      <ChangesTable organisation={organisation} log={log} search={search} page={filter.page!} />
    </Page>
  );
}

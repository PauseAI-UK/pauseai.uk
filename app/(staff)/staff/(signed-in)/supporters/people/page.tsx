import type { Metadata } from "next";
import { withChoosing } from "@/lib/broadcasts/supporter-pages.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { listSupporters, supporterChoices } from "@/lib/supporters/records.server";
import { supportersSearch, type SupportersSearch } from "@/lib/supporters/list-search";
import { deleteFilter, renameFilter, saveFilter, updateFilter } from "../../../saved-filter-actions";
import ErasedNotice from "../../../_components/erasure/ErasedNotice";
import { ChoosingBroadcastFrame, BroadcastSupporters } from "../../../_components/broadcasts/BroadcastSupporters";
import SupporterFilters, { supporterWords } from "../../../_components/supporters/SupporterFilters";
import SupportersTable from "../../../_components/supporters/SupportersTable";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { keepFilterForBroadcast, newBroadcast } from "../../../_components/broadcasts/start-actions";
import { openSavedList } from "@/lib/server/saved-lists.server";
import { supportersSavedList } from "../../../_components/supporters/saved-list.server";
import { supportersCopy } from "../../../_components/supporters/copy";

type Props = { searchParams: Promise<Partial<SupportersSearch>> };

/** The list's title, with its filters: the Near filter as typed, not looked up. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { organisation } = await requireStaff("supporters/people");
  const list = await openSavedList(supportersSavedList, await searchParams);
  return {
    title: await list.title(async (search) => supporterWords(search, await supporterChoices(), organisation)),
  };
}

/**
 * Everyone we know of, filtered, newest activity first; while it's choosing
 * who a draft broadcast goes to, the way back to it, and the draft's Consent,
 * which a saved filter loaded keeps and the list can't change.
 */
export default async function SupportersPage({ searchParams }: Props) {
  const { organisation } = await requireStaff("supporters/people");
  const asked = await searchParams;
  const { saved } = await openSavedList(supportersSavedList, asked);
  const { choosing, params, needsEvents } = await withChoosing(saved.params, asked.broadcast);
  const { filter, ...search } = supportersSearch(params);
  const [page, choices] = await Promise.all([listSupporters(filter), supporterChoices()]);
  return (
    <Page kind="list">
      <ChoosingBroadcastFrame
        choosing={choosing}
        needsEvents={needsEvents}
        search={search}
        total={page.total}
        keep={keepFilterForBroadcast}
      >
        <PageHead intro={supportersCopy.supporters.intro}>{supportersCopy.supporters.title}</PageHead>
        <ErasedNotice erased={search.erased} why={search.why} />
        <SupporterFilters
          organisation={organisation}
          search={search}
          choices={choices}
          near={page.near}
          lockConsent={Boolean(choosing)}
          openEvents={needsEvents}
          saved={{
            state: saved,
            actions: { save: saveFilter, update: updateFilter, rename: renameFilter, remove: deleteFilter },
          }}
        />
        <SupportersTable
          organisation={organisation}
          page={page}
          search={search}
          actions={<BroadcastSupporters search={search} total={page.total} action={newBroadcast} choosing={choosing} />}
        />
      </ChoosingBroadcastFrame>
    </Page>
  );
}

import type { Metadata } from "next";
import { listAsks } from "@/lib/asks/records.server";
import { politiciansPageData } from "@/lib/mailings/pages.server";
import { listParties } from "@/lib/politicians/records.server";
import type { PoliticiansSearch } from "@/lib/politicians/list-search";
import { requireStaff } from "@/lib/accounts/auth.server";
import {
  deleteMailingDraft,
  newMailing,
  pasteNames,
  pickFound,
  pickMany,
  pickPolitician,
  untickAll,
} from "../../../_components/mailings/pick-actions";
import { deleteFilter, renameFilter, saveFilter, updateFilter } from "../../../saved-filter-actions";
import { openSavedList } from "@/lib/server/saved-lists.server";
import { politiciansSavedList } from "../../../_components/politicians/saved-list.server";
import PoliticianFilters, { politicianWords } from "../../../_components/politicians/PoliticianFilters";
import PoliticiansList, { ChoosingHead, HouseTabs } from "../../../_components/politicians/PoliticiansList";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { politiciansCopy } from "../../../_components/politicians/copy";

type Props = { searchParams: Promise<Partial<PoliticiansSearch>> };

/** The list's title, with its house and filters. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  await requireStaff("politicians/people");
  const list = await openSavedList(politiciansSavedList, await searchParams);
  const [asks, parties] = await Promise.all([listAsks(), listParties()]);
  return { title: await list.title((search) => politicianWords(search, parties, asks)) };
}

/** The politicians list; while it's choosing who a draft is for, its tick boxes, ticked tab and names pasted. */
export default async function PoliticiansPage({ searchParams }: Props) {
  const { organisation } = await requireStaff("politicians/people");
  const { saved } = await openSavedList(politiciansSavedList, await searchParams);
  const { search, choosing, filtersHidden, list, asks, parties, tickedHere, pasted } = await politiciansPageData(
    saved.params,
  );
  return (
    <Page kind="list">
      <ChoosingHead choosing={choosing} cancel={deleteMailingDraft}>
        <PageHead intro={politiciansCopy.politicians.intro}>{politiciansCopy.politicians.title}</PageHead>
        <HouseTabs search={search} choosing={choosing} />
        <PoliticianFilters
          organisation={organisation}
          search={search}
          asks={asks}
          parties={parties}
          hidden={filtersHidden}
          saved={{
            state: saved,
            actions: { save: saveFilter, update: updateFilter, rename: renameFilter, remove: deleteFilter },
          }}
        />
        <PoliticiansList
          organisation={organisation}
          list={list}
          search={search}
          asks={asks}
          newMailing={newMailing}
          choosing={choosing}
          tickedHere={tickedHere}
          pasted={pasted.lines}
          skipped={pasted.skipped}
          actions={{ pick: pickPolitician, pickFound, pickMany, paste: pasteNames, untickAll }}
        />
      </ChoosingHead>
    </Page>
  );
}

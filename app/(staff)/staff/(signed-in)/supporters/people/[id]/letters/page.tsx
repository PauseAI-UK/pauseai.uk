import { staffHref } from "@/lib/staff-links";
import type { Metadata } from "next";
import { found } from "@/lib/found";
import { recentLetters } from "@/lib/letters/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { getSupporter } from "@/lib/supporters/records.server";
import { rowId } from "@/lib/list-params";
import { supporterTitle } from "@/lib/supporters/supporters";
import LettersTable from "../../../../../_components/letters/LettersTable";
import Page from "../../../../../_components/ui/Page";
import PageHead from "../../../../../_components/ui/PageHead";
import { lettersCopy } from "../../../../../_components/letters/copy";

type Params = { params: Promise<{ id: string }> };

/** The supporter with the ID in the URL, or a 404. */
async function supporterOf(params: Params["params"]) {
  return found(await getSupporter(found(rowId((await params).id))));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("supporters/people");
  return { title: lettersCopy.letters.fromTitle(supporterTitle((await supporterOf(params)).summary)) };
}

/** One supporter's letters, from their page, which is the way back. */
export default async function SupporterLettersPage({ params }: Params) {
  const { organisation } = await requireStaff("supporters/people");
  const { summary } = await supporterOf(params);
  const name = supporterTitle(summary);
  const letters = await recentLetters({ supporterId: summary.id });
  return (
    <Page
      kind="list"
      under="supporters/people"
      via={[{ href: staffHref.supporter(summary.id), label: name }]}
      here={lettersCopy.letters.title}
    >
      <PageHead>{lettersCopy.letters.fromTitle(name)}</PageHead>
      <LettersTable organisation={organisation} letters={letters} />
    </Page>
  );
}

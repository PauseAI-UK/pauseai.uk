import { staffHref } from "@/lib/staff-links";
import type { Metadata } from "next";
import { found } from "@/lib/found";
import { askToEdit } from "@/lib/asks/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { askFormSearch } from "@/lib/asks/forms";
import { type ParamValue } from "@/lib/list-params";
import { deleteAskNow, saveAskNow } from "../../../../../_components/asks/actions";
import AskForm from "../../../../../_components/asks/AskForm";
import Page from "../../../../../_components/ui/Page";
import PageHead from "../../../../../_components/ui/PageHead";
import { asksCopy } from "@/lib/asks/copy";

type Params = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, ParamValue>> };

export async function generateMetadata({ params }: Pick<Params, "params">): Promise<Metadata> {
  await requireStaff("politicians/asks");
  return { title: asksCopy.asks.editTitle(found(await askToEdit((await params).slug)).title) };
}

/** An ask, to change or delete. */
export default async function AskPage({ params, searchParams }: Params) {
  await requireStaff("politicians/asks");
  const ask = found(await askToEdit((await params).slug));
  const { back } = askFormSearch(await searchParams);
  return (
    <Page
      kind="form"
      under="politicians/asks"
      via={[{ href: staffHref.ask(ask.slug), label: ask.title }]}
      here={asksCopy.asks.edit}
    >
      <PageHead>{asksCopy.asks.editTitle(ask.title)}</PageHead>
      <AskForm ask={ask} back={back} save={saveAskNow} remove={deleteAskNow} />
    </Page>
  );
}

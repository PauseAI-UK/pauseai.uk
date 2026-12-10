import type { Metadata } from "next";
import { found } from "@/lib/found";
import { askTitle } from "@/lib/asks/records.server";
import { askPageData } from "@/lib/asks/summaries.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import AskView from "../../../../_components/asks/AskView";
import Page from "../../../../_components/ui/Page";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("politicians/asks");
  return { title: found(await askTitle((await params).slug)) };
}

/** An ask: what they were asked, how we asked, and their answers. */
export default async function AskPage({ params }: Params) {
  const { organisation } = await requireStaff("politicians/asks");
  const ask = found(await askPageData((await params).slug));
  return (
    <Page kind="record" under="politicians/asks" here={ask.title}>
      <AskView organisation={organisation} ask={ask} />
    </Page>
  );
}

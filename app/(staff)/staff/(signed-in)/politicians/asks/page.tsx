import { staffHref } from "@/lib/staff-links";
import type { Metadata } from "next";
import { buttonClass } from "@/components/ui/Button";
import { now } from "@/lib/now";
import { asksWithCounts } from "@/lib/asks/summaries.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { askFormSearch } from "@/lib/asks/forms";
import { firstOf, type ParamValue } from "@/lib/list-params";
import AsksList from "../../../_components/asks/AsksList";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import StaffLink from "../../../_components/ui/StaffLink";
import { asksCopy } from "@/lib/asks/copy";

export const metadata: Metadata = { title: asksCopy.asks.title };

export default async function AsksPage({ searchParams }: { searchParams: Promise<Record<string, ParamValue>> }) {
  const { organisation } = await requireStaff("politicians/asks");
  const params = await searchParams;
  const { notice } = askFormSearch(params);
  const asks = await asksWithCounts();
  return (
    <Page kind="month-list">
      <PageHead
        intro={asksCopy.asks.intro}
        action={
          <StaffLink className={buttonClass({ variant: "primary", fit: true })} href={staffHref.newAsk}>
            {asksCopy.asks.newTitle}
          </StaffLink>
        }
      >
        {asksCopy.asks.title}
      </PageHead>
      <AsksList organisation={organisation} asks={asks} now={now()} notice={notice} picked={firstOf(params.ask)} />
    </Page>
  );
}

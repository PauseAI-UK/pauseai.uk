import type { Metadata } from "next";
import { pageNumber, type ParamValue } from "@/lib/list-params";
import { listErrorsSeen } from "@/lib/oversight/errors-list.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { ERRORS_LIST } from "@/lib/oversight/list-search";
import ErrorsSeen from "../../../_components/oversight/ErrorsSeen";
import Page from "../../../_components/ui/Page";
import { shellCopy } from "../../../_components/shell/copy";

export const metadata: Metadata = { title: shellCopy.nav.parts["admin/errors"] };

/** What has gone wrong on the site outside a job's run, to do or done, the one seen most recently first. */
export default async function ErrorsPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Record<string, ParamValue>>>;
}) {
  const { organisation } = await requireStaff("admin/errors");
  const { page, done } = ERRORS_LIST.read(await searchParams);
  const showDone = done === "yes";
  return (
    <Page kind="list">
      <ErrorsSeen organisation={organisation} done={showDone} {...await listErrorsSeen(pageNumber(page), showDone)} />
    </Page>
  );
}

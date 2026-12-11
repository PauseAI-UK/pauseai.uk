import type { Metadata } from "next";
import { found } from "@/lib/found";
import { errorSeen } from "@/lib/oversight/errors-list.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { setErrorDoneNow } from "../../../../_components/oversight/actions";
import ErrorSeenView from "../../../../_components/oversight/ErrorSeenView";
import Page from "../../../../_components/ui/Page";
import { oversightCopy } from "@/lib/oversight/copy";

export const metadata: Metadata = { title: oversightCopy.errorsSeen.one.title };

/** One error: what it is, whether it's done, and its latest happening as it was thrown. */
export default async function ErrorSeenPage({ params }: { params: Promise<{ id: string }> }) {
  const { organisation } = await requireStaff("admin/errors");
  return (
    <Page kind="record" under="admin/errors" here={oversightCopy.errorsSeen.one.title}>
      <ErrorSeenView
        organisation={organisation}
        error={found(await errorSeen((await params).id))}
        setDone={setErrorDoneNow}
      />
    </Page>
  );
}

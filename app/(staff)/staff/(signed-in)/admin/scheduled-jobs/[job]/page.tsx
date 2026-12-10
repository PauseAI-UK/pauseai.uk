import type { Metadata } from "next";
import { found } from "@/lib/found";
import { jobAt } from "@/lib/import-runs";
import { listRuns, runningNow } from "@/lib/server/import-run-lists.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { now } from "@/lib/now";
import { decideImport, runJobNow } from "../../../../_components/jobs/actions";
import { ImportJobPage } from "../../../../_components/jobs/ImportJob";
import Page from "../../../../_components/ui/Page";
import { importRunsCopy } from "@/lib/import-runs-copy";

type Params = { params: Promise<{ job: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { organisation } = await requireStaff("admin/scheduled-jobs");
  return { title: importRunsCopy.jobTitles[found(jobAt((await params).job, organisation))] };
}

/** One import or check the organisation runs: what it does, its button, and every run it has made, newest first. */
export default async function ImportJobRoute({ params }: Params) {
  const { organisation } = await requireStaff("admin/scheduled-jobs");
  const job = found(jobAt((await params).job, organisation));
  const [runs, running] = await Promise.all([listRuns(job), runningNow(job)]);
  return (
    <Page kind="record" under="admin/scheduled-jobs" here={importRunsCopy.jobTitles[job]}>
      <ImportJobPage
        organisation={organisation}
        job={job}
        runs={runs}
        running={running}
        run={runJobNow.bind(null, job)}
        decide={decideImport}
        now={now()}
      />
    </Page>
  );
}

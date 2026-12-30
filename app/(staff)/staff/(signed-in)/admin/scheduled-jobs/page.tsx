import type { Metadata } from "next";
import { latestRuns, runningJobs } from "@/lib/server/import-run-lists.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { jobsOf } from "@/lib/import-runs";
import { waitingForKeys } from "@/lib/jobs/job-keys.server";
import { jobFailed, jobProblems } from "@/lib/email/job-notifications.server";
import { inboxDisconnected } from "@/lib/email/gmail-notifications.server";
import { stripsOnPage } from "@/lib/notifications/records.server";
import { importHeld } from "@/lib/politicians/import-notifications.server";
import { now } from "@/lib/now";
import { ImportOverview } from "../../../_components/jobs/ImportJob";
import PageStrips from "../../../_components/oversight/PageStrips";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { jobsCopy } from "../../../_components/jobs/copy";

export const metadata: Metadata = { title: jobsCopy.import.pageTitle };

/**
 * Every import and check, a card each, with how its newest run ended; each
 * card opens the job's page. Above them, what waits on the jobs for
 * someone, a strip each: an inbox disconnected, an import held, a run
 * failed or with problems.
 */
export default async function ImportPage() {
  const { organisation } = await requireStaff("admin/scheduled-jobs");
  const [newest, running, waiting] = await Promise.all([
    latestRuns(),
    runningJobs(),
    waitingForKeys(jobsOf(organisation)),
  ]);
  return (
    <Page
      kind="board"
      head={<PageHead intro={jobsCopy.import.pageIntro}>{jobsCopy.import.pageTitle}</PageHead>}
      strips={
        <PageStrips
          shown={stripsOnPage("admin/scheduled-jobs", [inboxDisconnected, importHeld, jobFailed, jobProblems])}
        />
      }
    >
      <ImportOverview organisation={organisation} newest={newest} running={running} waiting={waiting} now={now()} />
    </Page>
  );
}

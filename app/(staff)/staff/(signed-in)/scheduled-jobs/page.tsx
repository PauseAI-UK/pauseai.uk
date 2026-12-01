import type { Metadata } from "next";
import { latestRuns, runningJobs } from "@/lib/server/import-run-lists.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { jobFailed, jobProblems } from "@/lib/email/job-notifications.server";
import { inboxDisconnected } from "@/lib/email/gmail-notifications.server";
import { stripsOf } from "@/lib/email/notify.server";
import { importHeld } from "@/lib/politicians/import-notifications.server";
import { now } from "@/lib/now";
import { ImportOverview } from "../../_components/jobs/ImportJob";
import { dismissNotificationNow } from "../../_components/oversight/actions";
import NotificationStrips from "../../_components/email/NotificationStrips";
import Page from "../../_components/ui/Page";
import { jobsCopy } from "../../_components/jobs/copy";

export const metadata: Metadata = { title: jobsCopy.import.pageTitle };

/**
 * What waits on the jobs for someone, a strip each: an inbox disconnected,
 * an import held, a run failed or with problems. Then every import and check, a card each, with
 * how its newest run ended; each card opens the job's page.
 */
export default async function ImportPage() {
  const { email } = await requireStaff();
  const [newest, running, strips] = await Promise.all([
    latestRuns(),
    runningJobs(),
    stripsOf([inboxDisconnected, importHeld, jobFailed, jobProblems], email),
  ]);
  return (
    <Page kind="board">
      <ImportOverview
        newest={newest}
        running={running}
        now={now()}
        strips={<NotificationStrips strips={strips} dismiss={dismissNotificationNow} />}
      />
    </Page>
  );
}

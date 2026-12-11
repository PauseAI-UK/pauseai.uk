// The import log's words (lib/import-runs.ts, lib/server/import-runs.server.ts): each job's title, and the
// notifications when a job's run fails or has problems.
import type { ImportJob } from "@/lib/import-runs";

// How a notification of a job's run gone wrong clears, failed or with problems alike.
const CLEARS = "Fix the problem and get the run to work to clear this notification.";

export const importRunsCopy = {
  // Each job in the import log, by the title of its card on the Scheduled jobs page and of its own page. A
  // feature's copy that names its job reads its title here.
  jobTitles: {
    "import-parliament": "MPs and Lords from UK Parliament",
    "import-scottish-parliament": "MSPs from the Scottish Parliament",
    "import-senedd": "MSs from the Senedd",
    "import-ni-assembly": "MLAs from the Northern Ireland Assembly",
    "import-controlai": "ControlAI letter to the Prime Minister backing the Sobel bill",
    "import-controlai-statement": "ControlAI's UK campaign statement",
    "import-edm": "EDM for a global pause on superintelligent AI",
    "import-press": "Press survey",
    "import-luma": "Events, guests and subscriptions from Luma",
    "import-civicrm": "UK chapter contacts in CiviCRM",
    "read-gmail": "Replies, bounces and one-off emails from Gmail",
    "send-mailings": "Outgoing messages by Gmail, Postmark and WhatsApp",
    "tidy-logs": "Old logs, drafts and errors",
    "import-postal-codes": "⁂ Postal codes from GeoNames",
  } satisfies Record<ImportJob, string>,
  // A job's run going wrong, as a notification (lib/email/job-notifications.server.ts): one that failed, and one
  // that reported problems its run before didn't. Each one's title, and how it clears; for the email, the error or
  // each problem, a line; the button, to the job's page.
  notifications: {
    importFailed: {
      title: (job: string) => `The import '${job}' failed`,
      detail: CLEARS,
      error: (error: string) => `Error: "${error}"`,
    },
    importProblems: {
      title: (job: string) => `The import '${job}' had problems`,
      detail: CLEARS,
    },
    see: "See its runs",
  },
};

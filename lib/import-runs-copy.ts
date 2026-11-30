// The import log's words (lib/import-runs.ts, lib/server/import-runs.server.ts): each job's title, and the
// emails to staff when a job's run fails or has problems.
import type { ImportJob } from "@/lib/import-runs";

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
  } satisfies Record<ImportJob, string>,
  // The emails to the notification inbox (lib/email/notifications.server.ts) about a job's run.
  notifications: {
    // An import's run failed, after one that didn't: its title, its error, its page.
    // A run that went wrong along the way, without failing: each problem, a line.
    importProblems: {
      subject: (job: string) => `The import '${job}' had problems`,
      body: (job: string, problems: string[], link: string) =>
        `The import '${job}' ran, but:\n\n${problems.join("\n")}\n\nIt will try again at its next run, and you won't be emailed again until it has worked, or something else goes wrong.\n\nIts runs: ${link}`,
    },
    importFailed: {
      subject: (job: string) => `The import '${job}' failed`,
      body: (job: string, error: string, link: string) =>
        `The import '${job}' failed with the error: "${error}". It will try again at its next run, and you won't be emailed again until it has worked.\n\nIts runs: ${link}`,
    },
  },
};

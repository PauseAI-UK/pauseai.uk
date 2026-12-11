// Run in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff admin and accounts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example, Variant } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import Run from "./Run";
import {
  exampleControlAiResult,
  exampleControlAiStatementResult,
  exampleEdmResult,
  examplePressResult,
  exampleHeldImport,
  exampleImportResult,
  exampleFailedRun,
  exampleLumaResult,
  exampleDisconnectedGmail,
  exampleGmailResult,
  exampleLettersInboxRead,
  exampleCivicrmResult,
  exampleRun,
  exampleSendingResult,
  exampleTidyingResult,
} from "./RunList.examples";
import StaffPage from "../ui/StaffPage";
import { type ImportJob, type PoliticianImportJob } from "@/lib/import-runs";
import { HeldImportExample } from "./Run.gallery.client";
import { jobProblems } from "@/lib/jobs/copy";
import { staffAccount } from "@/lib/problems";

/** A body's import, as its page shows it: what it changed, and what relinking the one-off threads did. */
const importRun = (job: PoliticianImportJob, label: string): Variant => ({
  label,
  render: () => (
    <StaffPage as="div">
      <Run
        organisation={DEFAULT_ORGANISATION}
        run={exampleRun(job, {
          ...exampleImportResult,
          changes: { ...exampleHeldImport.result.changes, renamed: [], unofficial: [] },
          relinked: { read: 0, unread: 0, linked: 2, unlinked: 0, offices: 1 },
        })}
        open
      />
    </StaffPage>
  ),
});

// A run of each job, a row of its job's page, those with detail opened. A held import, with its buttons, is in the
// client file.
const RUNS: Record<ImportJob, Variant> = {
  "import-parliament": {
    label: "Parliament's import, held for a decision",
    render: () => (
      <StaffPage as="div">
        <HeldImportExample />
      </StaffPage>
    ),
  },
  "import-scottish-parliament": importRun("import-scottish-parliament", "The Scottish Parliament's import"),
  "import-senedd": importRun("import-senedd", "The Senedd's import"),
  "import-ni-assembly": importRun("import-ni-assembly", "The NI Assembly's import"),
  "import-controlai-statement": {
    label: "A read of ControlAI's statement",
    render: () => (
      <StaffPage as="div">
        <Run
          organisation={DEFAULT_ORGANISATION}
          run={exampleRun("import-controlai-statement", exampleControlAiStatementResult)}
        />
      </StaffPage>
    ),
  },
  "import-press": {
    label: "A call of the press survey, with finds left to read",
    render: () => (
      <StaffPage as="div">
        <Run organisation={DEFAULT_ORGANISATION} run={exampleRun("import-press", examplePressResult)} />
      </StaffPage>
    ),
  },
  "import-edm": {
    label: "A read of the EDM's signers",
    render: () => (
      <StaffPage as="div">
        <Run organisation={DEFAULT_ORGANISATION} run={exampleRun("import-edm", exampleEdmResult)} />
      </StaffPage>
    ),
  },
  "import-controlai": {
    label: "A read of ControlAI's letter, with names it couldn't place",
    render: () => (
      <StaffPage as="div">
        <Run
          organisation={DEFAULT_ORGANISATION}
          run={exampleRun("import-controlai", {
            ...exampleControlAiResult,
            problems: [
              { name: "Baroness Nobody", kind: "nobody", candidates: [] },
              { name: "Lord Sample", kind: "several", candidates: ["Lord Sample", "Lord Sample of Elsewhere"] },
            ],
          })}
          open
        />
      </StaffPage>
    ),
  },
  "import-luma": {
    label: "A Luma import cut short by its time, and one that changed hosts and looked up places",
    render: () => (
      <StaffPage as="div">
        <Run
          organisation={DEFAULT_ORGANISATION}
          run={exampleRun("import-luma", { ...exampleLumaResult, eventsLeft: 4, stoppedBy: "time" })}
        />
        <Run
          organisation={DEFAULT_ORGANISATION}
          run={exampleRun(
            "import-luma",
            {
              ...exampleLumaResult,
              hostsChanged: 1,
              contactPages: 10,
              places: { postcodes: 12, towns: 3, failed: false },
            },
            { id: 2 },
          )}
        />
      </StaffPage>
    ),
  },
  "import-civicrm": {
    label: "A pull from CiviCRM, one with numbers it couldn't read, and one too short to mark anyone gone",
    render: () => (
      <StaffPage as="div">
        <Run organisation={DEFAULT_ORGANISATION} run={exampleRun("import-civicrm", exampleCivicrmResult)} />
        <Run
          organisation={DEFAULT_ORGANISATION}
          run={exampleRun("import-civicrm", exampleCivicrmResult, {
            id: 2,
            problems: [jobProblems.civicrmNumbersUnread({ count: 3, contacts: [1201, 1874, 2290] })],
          })}
        />
        <Run
          organisation={DEFAULT_ORGANISATION}
          run={exampleRun(
            "import-civicrm",
            { ...exampleCivicrmResult, contacts: 120, gone: 0, held: true },
            {
              id: 3,
              problems: [jobProblems.civicrmTooFew({ returned: 120, before: 1536 })],
            },
          )}
        />
      </StaffPage>
    ),
  },
  "read-gmail": {
    label:
      "A read of Gmail, one account unread; one that disconnected an account; one with mail in the letters inbox not understood",
    render: () => (
      <StaffPage as="div">
        <Run
          organisation={DEFAULT_ORGANISATION}
          run={exampleRun("read-gmail", exampleGmailResult, {
            problems: [
              {
                ...jobProblems.couldntRead({ account: staffAccount("jo@pauseai.uk") }),
                said: "Gmail answered 500 for /history",
              },
            ],
          })}
          open
        />
        <Run
          organisation={DEFAULT_ORGANISATION}
          run={exampleRun(
            "read-gmail",
            { accounts: [exampleLettersInboxRead] },
            { id: 4, problems: [{ ...jobProblems.notUnderstood({ count: 2 }), told: true }] },
          )}
          open
        />
        <Run
          organisation={DEFAULT_ORGANISATION}
          run={exampleRun(
            "read-gmail",
            { accounts: [exampleGmailResult.accounts[0], exampleDisconnectedGmail] },
            {
              id: 3,
              problems: [
                {
                  ...jobProblems.couldntRead({ account: staffAccount("al@pauseai.uk") }),
                  said: "Google refused the token request: 400 invalid_grant",
                  told: true,
                },
              ],
            },
          )}
          open
        />
        <Run
          organisation={DEFAULT_ORGANISATION}
          run={exampleRun(
            "read-gmail",
            { accounts: [{ ...exampleGmailResult.accounts[0], restarted: true }] },
            { id: 2, startedBy: "jo@pauseai.uk" },
          )}
        />
      </StaffPage>
    ),
  },
  "send-mailings": {
    label: "An hour's sending",
    render: () => (
      <StaffPage as="div">
        <Run organisation={DEFAULT_ORGANISATION} run={exampleRun("send-mailings", exampleSendingResult)} open />
      </StaffPage>
    ),
  },
  "tidy-logs": {
    label: "A night's tidying",
    render: () => (
      <StaffPage as="div">
        <Run organisation={DEFAULT_ORGANISATION} run={exampleRun("tidy-logs", exampleTidyingResult)} open />
      </StaffPage>
    ),
  },
  "import-postal-codes": {
    label: "An import of a country's postal codes",
    render: () => (
      <StaffPage as="div">
        <Run
          organisation={DEFAULT_ORGANISATION}
          run={exampleRun("import-postal-codes", { codes: 41483, added: 12, changed: 3 })}
          open
        />
      </StaffPage>
    ),
  },
};

export const runGallery: Example[] = [
  {
    name: "Run",
    file: "app/(staff)/staff/_components/jobs/Run.tsx",
    variants: [
      ...Object.values(RUNS),
      {
        label: "A run that failed",
        render: () => (
          <StaffPage as="div">
            <Run
              organisation={DEFAULT_ORGANISATION}
              run={exampleFailedRun("tidy-logs", "An example error", { id: 4 })}
            />
          </StaffPage>
        ),
      },
    ],
  },
];

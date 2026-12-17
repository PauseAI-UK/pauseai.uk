"use client";

// ImportJob's examples, which log what's pressed (ImportJob.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { ImportJobPage } from "./ImportJob";
import { exampleFailedRun, exampleImportResult, exampleRun } from "./RunList.examples";
import { Logged, loggedDone } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";

/** The time the examples are shown at, after their runs. */
const NOW = new Date("2026-11-04T09:30:00Z");

/** A job's page, its button and any held import's buttons logged: Parliament's import with three runs, while a run started by a staff member or its schedule is going, or the ControlAI import, never run. */
export function ImportJobPageExample({
  never = false,
  running,
}: {
  never?: boolean;
  /** Who started the run going now, if one is. */
  running?: string;
}) {
  return (
    <Logged>
      {(log) =>
        never ? (
          <ImportJobPage
            waiting={false}
            organisation={DEFAULT_ORGANISATION}
            job="import-controlai"
            runs={[]}
            run={loggedDone(log, "run")}
            decide={loggedDone(log, "decide")}
            now={NOW}
          />
        ) : (
          <ImportJobPage
            waiting={false}
            organisation={DEFAULT_ORGANISATION}
            now={NOW}
            job="import-parliament"
            running={running ? { startedBy: running, startedAt: new Date("2026-11-04T09:00:00Z") } : undefined}
            runs={[
              exampleRun("import-parliament", exampleImportResult, { id: 7, at: new Date("2026-11-03T06:21:00Z") }),
              exampleFailedRun("import-parliament", "Parliament answered 500", {
                id: 6,
                at: new Date("2026-11-02T06:21:00Z"),
              }),
              exampleRun("import-parliament", exampleImportResult, { id: 5, at: new Date("2026-11-01T06:21:00Z") }),
            ]}
            run={loggedDone(log, "run")}
            decide={loggedDone(log, "decide")}
          />
        )
      }
    </Logged>
  );
}

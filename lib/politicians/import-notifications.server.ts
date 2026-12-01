import "server-only";
import { importPath } from "@/lib/import-runs";
import { importRunsCopy } from "@/lib/import-runs-copy";
import { query } from "@/lib/server/db.server";
import { staffLink } from "@/lib/email/notifications.server";
import { ended, type OpenKind } from "@/lib/email/notify.server";
import { importChangeCount, type ImportChanges } from "./import-changes";
import { politiciansCopy } from "./copy";

// A body's import of its members held for staff to decide on, as a
// notification about its job, as a job holds one at a time. Open until
// it's applied or discarded.

/** The changes of `job`'s held run, if it has one. */
async function heldChanges(job: string): Promise<ImportChanges | undefined> {
  const [held] = await query<{ changes: ImportChanges }>(
    "SELECT result->'changes' AS changes FROM import_runs WHERE job = $1 AND status = 'held' ORDER BY id DESC LIMIT 1",
    [job],
  );
  return held?.changes;
}

/** A body's import held: how many politicians it would change, and a link to review it. */
export const importHeld: OpenKind = {
  kind: "import-held",
  async message({ facts }, request) {
    const changes = await heldChanges(facts.job!);
    if (!changes) return null;
    const words = politiciansCopy.notifications.importHeld;
    const title = importRunsCopy.jobTitles[facts.job!];
    const count = importChangeCount(changes);
    return {
      subject: words.subject(title, count),
      text: words.body(title, count, staffLink(importPath(facts.job!), request)),
    };
  },
  async sweep(open) {
    for (const { facts } of open) {
      if (!(await heldChanges(facts.job!))) await ended("import-held", { job: facts.job! });
    }
  },
  strip: ({ facts }) => ({ ...politiciansCopy.notifications.importHeldStrip, href: importPath(facts.job!) }),
};

import "server-only";
import { importPath } from "@/lib/import-runs";
import { jobTitle } from "@/lib/import-runs-copy";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { query } from "@/lib/server/db.server";
import { defineKind, ended } from "@/lib/notifications/records.server";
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

const words = politiciansCopy.notifications.importHeld;

/** A body's import held: how many politicians it would change, and a link to review it. */
export const importHeld = defineKind({
  kind: "import-held",
  look: async ({ facts }) => {
    const changes = await heldChanges(facts.job!);
    return changes && { job: facts.job!, title: jobTitle(facts.job!, await currentOrganisation()), changes };
  },
  words: ({ job, title, changes }) => ({
    title: words.title(title, importChangeCount(changes)),
    detail: words.detail,
    action: words.action,
    href: importPath(job),
  }),
  async sweep(open) {
    for (const { facts } of open) {
      if (!(await heldChanges(facts.job!))) await ended("import-held", { job: facts.job! });
    }
  },
});

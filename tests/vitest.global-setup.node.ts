// Once, before the node project's test files: the migrated database each
// file that needs one copies (useTestDatabase in tests/database.ts), as the
// storyboard's flows copy theirs. Copying takes tens of milliseconds; running
// every migration in each file at once, while the others do the same, took
// over the 10s a hook gets on a loaded CI runner. On a server that syncs
// nothing to disk (throwawayServer), as copying and dropping one forces a
// checkpoint. Never analysed in the
// background, so each query is priced the same however slow the run
// (withoutAutovacuum).
//
// And a folder for each test file's tally of the queries it priced
// (tests/query-costs.ts), which the run ends by summing up.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";
import { summary, type Tally } from "./query-costs";
import { dropDatabase, freshDatabase, throwawayServer, withoutAutovacuum } from "@/scripts/fresh-database.mjs";

declare module "vitest" {
  export interface ProvidedContext {
    templateDatabase: string;
    /** Where each test file keeps its tally of queries priced; none where they aren't. */
    queryCostsDir?: string;
  }
}

/** Every test file's tally, kept in `dir` (keepTally). */
export function readTallies(dir: string): Tally[] {
  return readdirSync(dir).flatMap((file) =>
    readFileSync(join(dir, file), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Tally),
  );
}

export default function setup(project: TestProject) {
  // Netlify's build runs the unit tests with no Postgres (describeWithDatabase).
  if (process.env.NETLIFY === "true") return;
  // `npm run query-costs -- --full-size` fills one to a year's size, for every file to copy, and drops it itself.
  // Its tables are analysed and full, so its queries are priced as production's are, and aren't failed on.
  const full = process.env.QUERY_COSTS_TEMPLATE;
  if (full) {
    project.provide("templateDatabase", full);
    return;
  }
  throwawayServer();
  const name = `test_template_${process.pid}`;
  freshDatabase(name);
  withoutAutovacuum(name);
  project.provide("templateDatabase", name);
  const tallies = mkdtempSync(join(tmpdir(), "query-costs-"));
  project.provide("queryCostsDir", tallies);
  return () => {
    console.log(`\n${summary(readTallies(tallies))}`);
    rmSync(tallies, { recursive: true, force: true });
    dropDatabase(name);
  };
}

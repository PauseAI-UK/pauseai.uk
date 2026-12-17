import "server-only";
import { runKeysOf, type ImportJob } from "@/lib/import-runs";
import { organisationKey } from "@/lib/server/organisation-keys.server";

/**
 * Those of `jobs` that wait for a key, for the organisation in hand: a job
 * whose runs read a key to an outside service that isn't set, on its Keys
 * page or in the environment where it reads that (`runs` of its `keys`,
 * lib/import-runs.ts). Its scheduled runs don't start till
 * they are, rather than failing each time (./job-route.server.ts).
 */
export async function waitingForKeys(jobs: readonly ImportJob[]): Promise<ImportJob[]> {
  const waits = await Promise.all(
    jobs.map(async (job) => (await Promise.all(runKeysOf(job).map(organisationKey))).some((key) => !key)),
  );
  return jobs.filter((_, i) => waits[i]);
}

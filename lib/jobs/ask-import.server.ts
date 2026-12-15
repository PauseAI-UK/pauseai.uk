import "server-only";
import { alertStaffOfRun } from "@/lib/email/job-notifications.server";
import type { JobResults } from "@/lib/import-run-types";
import type { Reported } from "@/lib/problems";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction } from "@/lib/server/db.server";
import { asRun } from "@/lib/server/import-runs.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { problem } from "@/lib/server/problems.server";
import { staffToday } from "@/lib/staff-time";

// An import of who signed something: a job that reads a list of names from
// outside, matches each to a politician here, and makes the statuses of
// its ask match the list, nightly or when staff ask. Each is defined once,
// with defineAskImport(): ControlAI's letter and its statement, and the
// EDM's signers. The statuses it sets are its own, by `updated_by`: those
// for names no longer on the list go, and it never touches another ask's,
// or one set by anything else. A name it can't place is a problem of the
// run, so the run says so and staff are told.

/** The jobs that are an ask's import. */
type AskImportJob = "import-controlai" | "import-controlai-statement" | "import-edm";

/** A politician a list's names are matched among. */
export type AskCandidate = { id: number; house: string; officialId: number | null; name: string };

/**
 * The day a politician's status is dated: a day the list gives; today, the
 * organisation's; or the ask's own day, for one who signed before it went,
 * and today where that's still to come.
 */
export type SignedOn = { day: string } | "today" | "the ask's day";

/** How many names the list had, how many were matched, and the statuses set and removed. */
type Counts = { found: number; matched: number; added: number; removed: number };

/**
 * One ask's import: `Source` is what it fetches, `Found` a name on the
 * list, and `Unmatched` what it keeps of one it couldn't place.
 */
type AskImport<Job extends AskImportJob, Source, Found, Unmatched> = {
  job: Job;
  /** The ask whose statuses it sets. */
  ask: string;
  /** Who sets the statuses, in `updated_by`, and so whose they are to remove. */
  by: string;
  fetch: () => Promise<Source>;
  /** The names on the list. */
  parse: (source: Source) => Found[];
  /** Fewer names than this means the source has changed shape, so the run fails and nothing is changed. */
  minimum: number;
  /** What the run's failure says of a list with too few names. */
  tooFew: (found: number, source: Source) => string;
  /** Which politicians the names are matched among: a condition on politicians `p` and notable_people `n`. Never the test MPs, whose statuses are their own. */
  among: string;
  /** Who on the list is which politician, each with the day they signed, and those it couldn't place. */
  match: (found: Found[], candidates: AskCandidate[]) => { signed: Map<number, SignedOn>; unmatched: Unmatched[] };
  /** The audit log's entry for a run that changed anything, beside the entry for each politician; null for none. */
  summary: "import ControlAI letter" | null;
  /** The problem a run with names it couldn't place reports. */
  unplaced: (unmatched: Unmatched[]) => Reported;
  /** The job's account of the run. */
  result: (counts: Counts, unmatched: Unmatched[], source: Source) => JobResults[Job];
};

/**
 * The function that runs an ask's import: it reads the list and makes the
 * ask's statuses match it, keeping the result, or the failure, which it
 * then throws on.
 */
export function defineAskImport<Job extends AskImportJob, Source, Found, Unmatched>(
  spec: AskImport<Job, Source, Found, Unmatched>,
): (startedBy: string) => Promise<JobResults[Job]> {
  const { ask, by } = spec;
  const job: AskImportJob = spec.job;
  return async (startedBy) => {
    const { result } = await asRun(job, startedBy, alertStaffOfRun, async () => {
      const source = await spec.fetch();
      const found = spec.parse(source);
      if (found.length < spec.minimum) throw new Error(spec.tooFew(found.length, source));
      const today = staffToday(await currentOrganisation());
      const { result, unmatched } = await transaction(async (db) => {
        const candidates = await query<AskCandidate>(
          `SELECT n.id::int AS id, p.house, p.official_id AS "officialId", n.name
           FROM notable_people n JOIN politicians p ON p.id = n.id
           WHERE NOT p.is_test AND (${spec.among}) ORDER BY n.id`,
          [],
          db,
        );
        const { signed, unmatched } = spec.match(found, candidates);
        const ids = [...signed.keys()];
        const on = [...signed.values()];
        const added = await query<{ politicianId: number; date: string }>(
          `INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, status_date, updated_by)
           SELECT u.id, $2, 'letter', 'signed',
             CASE WHEN u.on_ask_day THEN least((SELECT date FROM asks WHERE slug = $2), u.day) ELSE u.day END, $3
           FROM unnest($1::bigint[], $4::date[], $5::boolean[]) AS u (id, day, on_ask_day)
           ON CONFLICT (notable_person_id, ask) DO NOTHING
           RETURNING notable_person_id::int AS "politicianId", to_char(status_date, 'YYYY-MM-DD') AS date`,
          [
            ids,
            ask,
            by,
            on.map((when) => (typeof when === "string" ? today : when.day)),
            on.map((when) => when === "the ask's day"),
          ],
          db,
        );
        const removed = await query<{ politicianId: number }>(
          `DELETE FROM ask_statuses WHERE ask = $2 AND updated_by = $3 AND NOT (notable_person_id = ANY($1::bigint[]))
           RETURNING notable_person_id::int AS "politicianId"`,
          [ids, ask, by],
          db,
        );
        if (spec.summary && added.length + removed.length > 0) {
          await logChange(
            by,
            spec.summary,
            { added: added.length, removed: removed.length, problems: unmatched.length },
            db,
          );
        }
        // One entry per politician, as setting a status by hand logs it, so their page can tell it.
        for (const { politicianId, date } of added) {
          await logChange(by, "set status", { politicianId, ask, status: "signed", date, note: "" }, db);
        }
        for (const { politicianId } of removed) {
          await logChange(by, "set status", { politicianId, ask, status: null, date: null, note: "" }, db);
        }
        const counts = { found: found.length, matched: ids.length, added: added.length, removed: removed.length };
        return { result: spec.result(counts, unmatched, source), unmatched };
      });
      if (unmatched.length > 0) problem(spec.unplaced(unmatched));
      return { status: "ok", result } as const;
    });
    return result;
  };
}

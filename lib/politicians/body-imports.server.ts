import "server-only";
import { STAFF_WORDS_LOCALE } from "@/lib/staff-vocabulary";
import type { PoliticianImportResult } from "@/lib/import-run-types";
import type { Body } from "@/lib/politician-houses";
import { publicText } from "@/lib/problems";
import { config } from "@/lib/server/config.server";
import { query, type Queryable } from "@/lib/server/db.server";
import { devolvedBodyAnswer, type DevolvedBody } from "@/lib/server/outside-services/devolved-bodies.server";
import { parliamentJson } from "@/lib/server/outside-services/parliament.server";
import { problem } from "@/lib/server/problems.server";
import { BODY_DEFINITIONS } from "./bodies";
import type { BodyList } from "./body-definition";
import constituencies from "./constituencies.json";
import { politicianProblems } from "./copy";
import type { Ending, OfficialMember } from "./import-changes";
import { parliamentEndings } from "./official-lists.server";
import { addPolitician, FOUND_BY_POSTCODE } from "./records.server";
import { TEST_MPS } from "./test-mps";

// What only the server does of each body's import
// (lib/politicians/imports.server.ts), by body: asking its site for its
// lists, and its own steps, which every import runs at the same points,
// whether it's applied as it runs or held and applied by staff later. Every
// body says each part, as none has a default: one with nothing to do says
// null. What a body is otherwise is its definition (./body-definition.ts).

/** What a body's own step after its list is applied found, which the run keeps: Parliament's, the seats with no MP. */
export type AfterApplying = Pick<PoliticianImportResult, "vacant">;

export type BodyImport = {
  /** What its site answers for one of its lists (`lists` in ./body-definition.ts), through its outside service's binding. */
  answer: <Answer>(list: BodyList<Answer>) => Promise<Answer>;
  /** Why each of these members left, by the ID the body gives them: only those it says of. */
  endings: (ids: number[]) => Promise<Map<number, Ending>>;
  /** Its own step before its list is compared with ours and applied, in the same transaction, or null. */
  before: ((db: Queryable) => Promise<void>) | null;
  /** Its own step once its list has been applied, which gives what it found, or null. */
  after: (() => Promise<AfterApplying>) | null;
};

/**
 * The test MPs, whose letters go to TEST_MP_EMAIL: kept in step with that
 * setting by Parliament's import, except the one who has no email and the
 * one with an address of their own. Their statuses are set only when
 * they're added, so staff can change them.
 */
async function ensureTestMps(db: Queryable): Promise<void> {
  const email = config.testMpEmail ?? null;
  for (const mp of TEST_MPS) {
    const address = mp.noEmail ? null : (mp.email ?? email);
    const [existing] = await query<{ id: number }>(
      `UPDATE notable_people SET email = $2, updated_at = now()
       WHERE id = (SELECT id FROM politicians WHERE test_postcode = $1) RETURNING id::int AS id`,
      [mp.postcode, address],
      db,
    );
    if (existing) continue;
    const id = await addPolitician(
      { house: "commons", name: mp.name, salutation: mp.salutation, constituency: mp.constituency, email: address },
      db,
      mp.postcode,
    );
    for (const [ask, status] of Object.entries(mp.statuses)) {
      await query(
        `INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, updated_by)
         SELECT $1, slug, kind, $3, 'sync' FROM asks WHERE slug = $2`,
        [id, ask, status],
        db,
      );
    }
  }
}

/**
 * The constituencies with no MP in office, and a problem for any with two:
 * every constituency has one, but for a vacancy before a by-election, or a
 * postcode would find the wrong MP or none.
 */
async function checkSeats(): Promise<AfterApplying> {
  const rows = await query<{ constituency: string; mps: number }>(
    `SELECT p.constituency, count(*)::int AS mps FROM politicians p JOIN notable_people n USING (id)
     WHERE ${FOUND_BY_POSTCODE} AND n.status = 'in_office' AND NOT p.is_test AND p.constituency IS NOT NULL
     GROUP BY p.constituency`,
  );
  const held = new Map(rows.map((row) => [row.constituency, row.mps]));
  const doubled = rows.filter((row) => row.mps > 1).map((row) => row.constituency);
  if (doubled.length > 0) problem(politicianProblems.twoMps({ constituencies: doubled.map(publicText) }));
  return {
    vacant: Object.values(constituencies)
      .filter((name) => !held.has(name))
      .sort((a, b) => a.localeCompare(b, STAFF_WORDS_LOCALE)),
  };
}

/**
 * The devolved bodies' answer to why a member left: nothing. Each lists
 * its sitting members alone, and says nothing of one who's gone, so they're
 * marked as having left office, with no date or reason (compareMembers).
 */
const saysNoEndings = async (): Promise<Map<number, Ending>> => new Map();

/** A devolved body's import: its lists through the binding they share, and no steps of its own. */
const devolved = (body: DevolvedBody): BodyImport => ({
  answer: (list) => devolvedBodyAnswer(body, list),
  endings: saysNoEndings,
  before: null,
  after: null,
});

export const BODY_IMPORTS: Record<Body, BodyImport> = {
  parliament: {
    // Every list of Parliament's is JSON.
    answer: (list) => parliamentJson(list.url, list.shape),
    endings: parliamentEndings,
    before: ensureTestMps,
    after: checkSeats,
  },
  "scottish-parliament": devolved("scottish-parliament"),
  senedd: devolved("senedd"),
  "ni-assembly": devolved("ni-assembly"),
};

/** A body's sitting members as of `now`, as its lists give them: each list asked at once, then read by its definition. */
export async function membersNow(body: Body, now: Date): Promise<OfficialMember[]> {
  const definition = BODY_DEFINITIONS[body];
  const answers = await Promise.all(definition.lists.map((list) => BODY_IMPORTS[body].answer(list)));
  return definition.members(answers, now);
}

/** Runs a body's own step before its list is applied, if it has one, in the import's transaction. */
export async function beforeApplying(body: Body, db: Queryable): Promise<void> {
  await BODY_IMPORTS[body].before?.(db);
}

/** Runs a body's own step once its list has been applied, if it has one, and gives what it found for the run to keep. */
export async function afterApplying(body: Body): Promise<AfterApplying> {
  return (await BODY_IMPORTS[body].after?.()) ?? {};
}

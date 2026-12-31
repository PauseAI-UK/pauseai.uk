import "server-only";
import { NEWER_RUN, type PoliticianImportJob } from "@/lib/import-runs";
import type { PoliticianImportResult } from "@/lib/import-run-types";
import { houseDefinition, housesOf, type Body } from "@/lib/politician-houses";
import { BODY_DEFINITIONS, BODY_JOBS, bodyOfJob } from "./bodies";
import { afterApplying, beforeApplying, BODY_IMPORTS, membersNow } from "./body-imports.server";
import { ownDomains } from "./domains";
import {
  added,
  compareMembers,
  holdsImport,
  importChangeCount,
  keptSalutations,
  matchMembers,
  misspeltSalutations,
  missingHonours,
  sharedAddresses,
  updated,
  type Ending,
  type Honour,
  type ImportChanges,
  type OfficialMember,
  type OurPolitician,
} from "./import-changes";
import { isSharedInbox } from "@/lib/letters/one-off";
import { personalSalutation, surnameOf } from "./salutation";
import { auditActions, logChange } from "@/lib/server/audit.server";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { asRun } from "@/lib/server/import-runs.server";
import { alertStaffOfRun } from "@/lib/email/job-notifications.server";
import { notify } from "@/lib/email/notify.server";
import { ended } from "@/lib/notifications/records.server";
import { importHeld } from "./import-notifications.server";
import { relinkOneOffs } from "@/lib/letters/one-off-relink.server";
import { memberHonours, memberPeople } from "./official-lists.server";
import { problem } from "@/lib/server/problems.server";
import { politicianProblems } from "./copy";
import { publicText } from "@/lib/problems";
import { orFallback } from "@/lib/server/outside-services/fallback.server";

// Imports each body's members from its own list, nightly
// (/api/cron/import-<body>) or when staff ask: Parliament's, both Houses;
// the Scottish Parliament's; the Senedd's; the Northern Ireland Assembly's.
// Each politician is matched by the ID their body gives them, or the first
// time, by name (lib/politicians/import-changes.ts). An import adds new members,
// updates names, parties, seats and emails, marks those who've left, and
// keeps each address their body lists and each domain of their own, which
// say whose a one-off thread is, then relinks the threads. One that would
// change too much, or anyone's name, is held for a person to apply or
// discard. Every run goes in the import log, under its job. What differs
// by body is the body's own to say: its list, its job and where a
// salutation comes from (./body-definition.ts), and its own steps before
// and after its list is applied (./body-imports.server.ts), which a run
// applied as it runs and one staff apply later both run.

/** How long relinking reads quotes not yet stored, leaving the run time to finish inside a Netlify function's 30 seconds. */
const READ_QUOTES_MS = 8_000;

/**
 * A body's politicians as an import compares them, test politicians aside.
 * Staff set a salutation by hand when a staff member's edit, logged by their
 * email, changed it; an import's is logged by its job.
 */
async function bodyPoliticians(body: Body, db?: Queryable): Promise<OurPolitician[]> {
  return query<OurPolitician>(
    `SELECT n.id::int AS id, p.official_id AS "officialId", p.house, n.name, n.salutation,
       n.salutation_to_check AS "salutationToCheck",
       EXISTS (SELECT 1 FROM audit_log l WHERE l.action = ${auditActions("edit politician")}
         AND l.politician_id = n.id AND l.details->'changed' ? 'salutation' AND l.actor LIKE '%@%')
         AS "salutationByStaff",
       p.constituency, p.party, p.country, n.email, n.status,
       coalesce(array_agg(a.address ORDER BY a.address) FILTER (WHERE a.address IS NOT NULL), '{}') AS listed
     FROM notable_people n JOIN politicians p ON p.id = n.id
       LEFT JOIN politician_addresses a ON a.notable_person_id = n.id AND a.source = 'parliament'
     WHERE NOT p.is_test AND p.house = ANY($1::text[])
     GROUP BY n.id, p.id ORDER BY n.id`,
    [housesOf(body)],
    db,
  );
}

/** The members with no address two of them list, or that's a shared inbox: neither is anyone's own. */
function withoutShared(members: OfficialMember[]): OfficialMember[] {
  const shared = sharedAddresses(members);
  return members.map((m) => ({ ...m, emails: m.emails.filter((e) => !shared.has(e) && !isSharedInbox(e)) }));
}

/**
 * The members, each with a salutation by rule where their body's list gave
 * them none, as it records no title for them: from their gender in
 * Wikidata, for a body whose genders come from there (`salutations` in
 * ./body-definition.ts), looked up only for those who need one, new
 * members and those whose salutation is waiting to be checked. If Wikidata
 * can't be asked, they go without, and are asked about next time.
 */
async function withSalutations(
  body: Body,
  members: OfficialMember[],
  ours: OurPolitician[],
): Promise<OfficialMember[]> {
  if (BODY_DEFINITIONS[body].salutations.genders !== "wikidata") return members;
  const pairs = matchMembers(ours, members);
  const need = members
    .filter((m) => m.salutation === null && (!pairs.has(m) || pairs.get(m)!.salutationToCheck))
    .map((m) => m.officialId);
  if (need.length === 0) return members;
  const people = await orFallback(politicianProblems.genderLookupFailed(), undefined, () => memberPeople(body, need));
  if (!people) return members;
  return members.map((m) => {
    const person = people.get(m.officialId);
    if (!person) return m;
    const first = m.name.split(/\s+/)[0];
    // Wikidata's surname can be part of theirs ("Cooper" for Sarah Cooper-Lesadd, "Iorwerth" for Rhun ap Iorwerth),
    // so it's used only where their name ends with it, and is longer than the surname the name gives.
    const own = surnameOf(m.name);
    const wikidata = person.surname && m.name.endsWith(` ${person.surname}`) ? person.surname : "";
    const surname = m.surname ?? (wikidata.length > own.length ? wikidata : own);
    return { ...m, salutation: personalSalutation({ first, surname }, person.gender) };
  });
}

/**
 * Which members Wikidata calls Sir or Dame, by the ID their body gives them,
 * peers aside, as a peer's title outranks a knighthood. If Wikidata can't be
 * asked, no one, and the run says so.
 */
async function honoursOf(body: Body, members: OfficialMember[]): Promise<Map<number, Honour>> {
  return orFallback(politicianProblems.honourLookupFailed(), new Map<number, Honour>(), () =>
    memberHonours(
      body,
      members.filter((m) => !houseDefinition(m.house).peers).map((m) => m.officialId),
    ),
  );
}

/** Writes a politician's imported fields over their two rows. */
async function writeFields(id: number, fields: ReturnType<typeof added>, db: Queryable): Promise<void> {
  await query(
    `UPDATE notable_people SET name = $2, salutation = $3, salutation_to_check = $4, email = $5, status = $6,
       updated_at = now() WHERE id = $1`,
    [id, fields.name, fields.salutation, fields.salutationToCheck, fields.email, fields.status],
    db,
  );
  await query(
    "UPDATE politicians SET official_id = $2, house = $3, constituency = $4, party = $5, country = $6 WHERE id = $1",
    [id, fields.officialId, fields.house, fields.constituency, fields.party, fields.country],
    db,
  );
}

/**
 * Keeps each address the list gives its members, by whose: one listed for
 * someone else now is theirs alone, and one no longer listed stays, as a past
 * one. Then each body's own domains, from their email and web addresses: one
 * of theirs no longer listed goes.
 */
async function saveListed(body: Body, people: { id: number; member: OfficialMember }[], db: Queryable): Promise<void> {
  const listed = people.flatMap(({ id, member }) => member.emails.map((address) => ({ id, address })));
  await query(
    `DELETE FROM politician_addresses a USING unnest($1::text[], $2::bigint[]) AS l (address, id)
     WHERE a.source = 'parliament' AND a.address = l.address AND a.notable_person_id <> l.id`,
    [listed.map((l) => l.address), listed.map((l) => l.id)],
    db,
  );
  await query(
    `INSERT INTO politician_addresses (address, notable_person_id, source)
     SELECT address, id, 'parliament' FROM unnest($1::text[], $2::bigint[]) AS l (address, id) ON CONFLICT DO NOTHING`,
    [listed.map((l) => l.address), listed.map((l) => l.id)],
    db,
  );
  const domains = ownDomains(
    people.map(({ id, member }) => ({ id, addresses: [...member.emails, ...member.websites] })),
  );
  await query(
    `DELETE FROM politician_domains WHERE NOT (domain = ANY($1::text[]))
       AND notable_person_id IN (SELECT id FROM politicians WHERE house = ANY($2::text[]))`,
    [[...domains.keys()], housesOf(body)],
    db,
  );
  await query(
    `INSERT INTO politician_domains (domain, notable_person_id) SELECT * FROM unnest($1::text[], $2::bigint[])
     ON CONFLICT (org_id, domain) DO UPDATE SET notable_person_id = EXCLUDED.notable_person_id, seen_at = now()`,
    [[...domains.keys()], [...domains.values()]],
    db,
  );
}

/**
 * Makes a body's politicians match its list: adds the new members, updates
 * the rest and marks those who've left, each in the audit log, by their
 * row's id, so their page can tell it; then keeps their addresses.
 */
async function applyMembers(
  body: Body,
  members: OfficialMember[],
  endings: ReadonlyMap<number, Ending>,
  db: Queryable,
): Promise<ImportChanges> {
  const { job } = BODY_DEFINITIONS[body];
  const { pairs, ...changes } = compareMembers(await bodyPoliticians(body, db), members, endings);
  const changed = new Map(changes.changed.map((c) => [c.id, c]));
  const people: { id: number; member: OfficialMember }[] = [];
  for (const [member, ourOne] of pairs) {
    people.push({ id: ourOne.id, member });
    const change = changed.get(ourOne.id);
    if (!change) continue;
    await writeFields(ourOne.id, updated(ourOne, member), db);
    await logChange(job, "edit politician", change, db);
  }
  for (const member of changes.added) {
    const fields = added(member);
    const [{ id }] = await query<{ id: number }>(
      `INSERT INTO notable_people (kind, name, salutation, salutation_to_check, email, status)
       VALUES ('politician', $1, $2, $3, $4, 'in_office') RETURNING id::int AS id`,
      [fields.name, fields.salutation, fields.salutationToCheck, fields.email],
      db,
    );
    await query(
      `INSERT INTO politicians (id, house, constituency, party, country, official_id) VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, fields.house, fields.constituency, fields.party, fields.country, fields.officialId],
      db,
    );
    people.push({ id, member });
    await logChange(job, "add politician", { id, ...fields }, db);
  }
  for (const leaver of changes.left) {
    await query(
      "UPDATE notable_people SET status = $2, updated_at = now() WHERE id = $1",
      [leaver.id, leaver.status],
      db,
    );
    await logChange(
      job,
      "edit politician",
      {
        id: leaver.id,
        name: leaver.name,
        changed: { status: ["in_office", leaver.status] },
        date: leaver.date,
        note: leaver.reason ?? "",
      },
      db,
    );
  }
  await saveListed(body, people, db);
  await savePhotos(people, db);
  return changes;
}

/**
 * Keeps each member's photo as the list gives it, or none where it gives
 * none. Not a change to their record, so it isn't in the import's changes.
 */
async function savePhotos(people: { id: number; member: OfficialMember }[], db: Queryable): Promise<void> {
  await query(
    `UPDATE politicians p SET photo_url = l.photo FROM unnest($1::bigint[], $2::text[]) AS l (id, photo)
     WHERE p.id = l.id AND p.photo_url IS DISTINCT FROM l.photo`,
    [people.map(({ id }) => id), people.map(({ member }) => member.photo ?? null)],
    db,
  );
}

export type PoliticianImportOutcome = { status: "applied" | "held" | "unchanged"; result: PoliticianImportResult };

/**
 * Reads a body's list and applies it, or holds it if it would change too
 * much, keeping the run either way, and opening a notification for one
 * newly held. `startedBy` is NIGHTLY or the staff member's email.
 */
export async function importPoliticians(body: Body, startedBy: string): Promise<PoliticianImportOutcome> {
  const { job } = BODY_DEFINITIONS[body];
  let newlyHeld = false;
  const done = await asRun(job, startedBy, alertStaffOfRun, async () => {
    const fetched = withoutShared(await membersNow(body, new Date()));
    const before = await bodyPoliticians(body);
    const leaving = compareMembers(before, fetched).left;
    const ids = before.flatMap((p) =>
      leaving.some((l) => l.id === p.id) && p.officialId !== null ? [p.officialId] : [],
    );
    const endings = await BODY_IMPORTS[body].endings(ids);
    const members = await withSalutations(body, fetched, before);
    const honours = await honoursOf(body, members);
    const outcome = await transaction(async (db): Promise<PoliticianImportOutcome> => {
      await beforeApplying(body, db);
      const ours = await bodyPoliticians(body, db);
      const { pairs, ...changes } = compareMembers(ours, members, endings);
      for (const kept of keptSalutations(pairs)) {
        problem(
          politicianProblems.keptSalutation({
            name: publicText(kept.name),
            ours: publicText(kept.ours),
            body,
            theirs: publicText(kept.theirs),
          }),
        );
      }
      for (const slip of misspeltSalutations(pairs, changes.added)) {
        problem(
          politicianProblems.misspeltSalutation({
            name: publicText(slip.name),
            salutation: publicText(slip.salutation),
          }),
        );
      }
      for (const missing of missingHonours(pairs, changes.added, honours)) {
        problem(
          politicianProblems.missingHonour({
            name: publicText(missing.name),
            salutation: publicText(missing.salutation),
            honour: missing.honour,
          }),
        );
      }
      // The very first import of a body fills it from nothing, so there's nothing to check it against.
      const held = ours.length > 0 && holdsImport(changes);
      const count = importChangeCount(changes);
      if (!held) await applyMembers(body, members, endings, db);
      // Only the newest list can be applied, so an earlier one still held is discarded: held, this one replaces it.
      const replaced = await query(
        `UPDATE import_runs SET status = 'discarded', decided_by = $2, decided_at = now()
         WHERE job = $1 AND status = 'held' RETURNING 1`,
        [job, NEWER_RUN],
        db,
      );
      newlyHeld = held && replaced.length === 0;
      const counts = { job, added: changes.added.length, left: changes.left.length, changed: changes.changed.length };
      if (count > 0) await logChange(job, held ? "hold politician import" : "apply politician import", counts, db);
      return {
        status: held ? "held" : count > 0 ? "applied" : "unchanged",
        result: { changes, ...(held ? { members, endings: [...endings] } : {}) },
      };
    });
    if (outcome.status !== "held") {
      Object.assign(outcome.result, await afterApplying(body));
      outcome.result.relinked = await relinkOneOffs(Date.now() + READ_QUOTES_MS);
    }
    return outcome;
  });
  // Once the run is kept, so its email can say what it holds.
  if (newlyHeld) await notify(importHeld, { job }, {});
  return done;
}

/** A body's import as a scheduled run answers it: its status and how many changed. */
export async function importBodyCounts(body: Body, startedBy: string) {
  const { status, result } = await importPoliticians(body, startedBy);
  const { added, changed, left } = result.changes;
  return { status, added: added.length, changed: changed.length, left: left.length };
}

/** Whether a job is a body's import. */
export function isPoliticianImport(job: string): job is PoliticianImportJob {
  return bodyOfJob(job) !== undefined;
}

/**
 * Applies or discards a held import, which ends its notification. Applying
 * it runs the body's own steps around it, as a run that's applied at once
 * does, and keeps what the step after found on the run. False if there's no
 * held import with that ID.
 */
export async function decideHeldImport(id: number, decision: "apply" | "discard", staff: string): Promise<boolean> {
  const job = await transaction(async (db) => {
    const [held] = await query<{ job: PoliticianImportJob; members: OfficialMember[]; endings: [number, Ending][] }>(
      `SELECT job, result->'members' AS members, result->'endings' AS endings FROM import_runs
       WHERE id = $1 AND job = ANY($2::text[]) AND status = 'held' FOR UPDATE`,
      [id, BODY_JOBS],
      db,
    );
    if (!held) return undefined;
    if (decision === "apply") {
      const body = bodyOfJob(held.job)!;
      await beforeApplying(body, db);
      await applyMembers(body, held.members, new Map(held.endings), db);
    }
    await query(
      "UPDATE import_runs SET status = $2, decided_by = $3, decided_at = now() WHERE id = $1",
      [id, decision === "apply" ? "applied" : "discarded", staff],
      db,
    );
    await logChange(staff, `${decision} held politician import`, { id, job: held.job }, db);
    return held.job;
  });
  if (!job) return false;
  await ended("import-held", { job });
  if (decision === "apply") {
    await query("UPDATE import_runs SET result = result || $2::jsonb WHERE id = $1", [
      id,
      await afterApplying(bodyOfJob(job)!),
    ]);
    await relinkOneOffs(Date.now() + READ_QUOTES_MS);
  }
  return true;
}

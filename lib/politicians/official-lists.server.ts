import "server-only";
import type { Body } from "@/lib/politician-houses";
import { BODY_DEFINITIONS } from "./bodies";
import type { Ending, Honour } from "./import-changes";
import { MEMBER_ENDING, memberUrl, parliamentEnding } from "./parliament";
import {
  HONOURED,
  honoursIn,
  honoursQuery,
  PEOPLE,
  peopleIn,
  peopleQuery,
  THEYWORKFORYOU,
  THEYWORKFORYOU_PEOPLE,
  theyWorkForYouIds,
  WIKIDATA_QUERY,
  type WikidataPerson,
} from "./wikidata";
import { parliamentJson } from "@/lib/server/outside-services/parliament.server";
import { wikidataAnswer, wikidataJson } from "@/lib/server/outside-services/wikidata.server";

// What's asked about a body's members beside its list of them
// (./body-imports.server.ts): why Parliament's left, and what Wikidata says
// of any body's. The bindings (lib/server/outside-services/) fetch each
// answer, and ./parliament.ts and ./wikidata.ts know the paths and read
// the answers. Genders are asked only when a member's salutation needs
// one, and honours on every import.

/** Why each of these members' membership of Parliament ended, by their ID, a few at a time. */
export async function parliamentEndings(ids: number[]): Promise<Map<number, Ending>> {
  const endings = new Map<number, Ending>();
  for (let i = 0; i < ids.length; i += 5) {
    const batch = ids.slice(i, i + 5);
    const answers = await Promise.all(batch.map((id) => parliamentJson(memberUrl(id), MEMBER_ENDING)));
    batch.forEach((id, j) => endings.set(id, parliamentEnding(answers[j])));
  }
  return endings;
}

/**
 * What Wikidata says of a body's members, by the ID their body gives them:
 * `read` asks it of their IDs as Wikidata keeps them, by its property for
 * them (the body's `wikidata`), and gives each answer by that ID. Only
 * those Wikidata knows.
 */
async function byMember<T>(
  body: Body,
  ids: number[],
  read: (property: string, values: string[]) => Promise<Map<string, T>>,
): Promise<Map<number, T>> {
  if (ids.length === 0) return new Map();
  const { property, theyWorkForYouScheme } = BODY_DEFINITIONS[body].wikidata;
  const theirs =
    theyWorkForYouScheme === null
      ? new Map(ids.map((id) => [id, String(id)]))
      : theyWorkForYouIds(await wikidataJson(THEYWORKFORYOU_PEOPLE, THEYWORKFORYOU), theyWorkForYouScheme);
  const values = ids.flatMap((id) => (theirs.has(id) ? [theirs.get(id)!] : []));
  if (values.length === 0) return new Map();
  const found = await read(property, values);
  return new Map(
    ids.flatMap((id) => {
      const answer = found.get(theirs.get(id) ?? "");
      return answer === undefined ? [] : [[id, answer] as const];
    }),
  );
}

/** A body's members' genders and surnames, by the ID their body gives them. */
export async function memberPeople(body: Body, ids: number[]): Promise<Map<number, WikidataPerson>> {
  return byMember(body, ids, async (property, values) =>
    peopleIn(await wikidataAnswer(WIKIDATA_QUERY, PEOPLE, peopleQuery(property, values))),
  );
}

/** Which of a body's members Wikidata calls Sir or Dame, by the ID their body gives them. */
export async function memberHonours(body: Body, ids: number[]): Promise<Map<number, Honour>> {
  return byMember(body, ids, async (property, values) =>
    honoursIn(await wikidataAnswer(WIKIDATA_QUERY, HONOURED, honoursQuery(property, values))),
  );
}

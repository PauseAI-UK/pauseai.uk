import "server-only";
import type { Body, Ending, Honour, OfficialMember } from "./import-changes";
import { NI_CONTACTS_URL, NI_MEMBERS_URL, niAssemblyMembers } from "./ni-assembly";
import { memberUrl, parliamentEnding, parliamentMembers, parliamentMembersUrl } from "./parliament";
import {
  SCOTTISH_PARLIAMENT_API,
  SCOTTISH_PARLIAMENT_LISTS,
  scottishParliamentMembers,
  type ScottishParliamentLists,
} from "./scottish-parliament";
import { SENEDD_MEMBERS_URL, seneddMembers } from "./senedd";
import {
  honoursIn,
  honoursQuery,
  peopleIn,
  peopleQuery,
  THEYWORKFORYOU_PEOPLE,
  theyWorkForYouIds,
  WIKIDATA_IDS,
  WIKIDATA_QUERY,
  type WikidataPerson,
} from "./wikidata";
import { devolvedBodyJson, devolvedBodyXml } from "@/lib/server/outside-services/devolved-bodies.server";
import { parliamentJson } from "@/lib/server/outside-services/parliament.server";
import { wikidataAnswer, wikidataJson } from "@/lib/server/outside-services/wikidata.server";

// Each body's list of its members, and what Wikidata says of them, asked
// for now: the bindings (lib/server/outside-services/) fetch each answer,
// and ./parliament.ts, ./scottish-parliament.ts, ./senedd.ts,
// ./ni-assembly.ts and ./wikidata.ts know the paths and read the answers.
// Genders are asked only when a member's salutation needs one, and honours
// on every import.

/** Every sitting member of both Houses, with their emails and websites, as Parliament lists them. */
export async function parliamentMembersNow(): Promise<OfficialMember[]> {
  const [commons, lords] = await Promise.all([
    parliamentJson(parliamentMembersUrl("Commons")),
    parliamentJson(parliamentMembersUrl("Lords")),
  ]);
  return [...parliamentMembers(commons), ...parliamentMembers(lords)];
}

/** Why each of these members' membership ended, by their ID, a few at a time. */
export async function parliamentEndings(ids: number[]): Promise<Map<number, Ending>> {
  const endings = new Map<number, Ending>();
  for (let i = 0; i < ids.length; i += 5) {
    const batch = ids.slice(i, i + 5);
    const answers = await Promise.all(batch.map((id) => parliamentJson(memberUrl(id))));
    batch.forEach((id, j) => endings.set(id, parliamentEnding(answers[j])));
  }
  return endings;
}

/** The Scottish Parliament's sitting members, its lists read at once. */
export async function scottishParliamentMembersNow(now: Date): Promise<OfficialMember[]> {
  const lists = await Promise.all(
    SCOTTISH_PARLIAMENT_LISTS.map((list) =>
      devolvedBodyJson("scottish-parliament", `${SCOTTISH_PARLIAMENT_API}/${list}`),
    ),
  );
  return scottishParliamentMembers(
    Object.fromEntries(SCOTTISH_PARLIAMENT_LISTS.map((list, i) => [list, lists[i]])) as ScottishParliamentLists,
    now,
  );
}

/** The Senedd's sitting members. */
export async function seneddMembersNow(): Promise<OfficialMember[]> {
  return seneddMembers(await devolvedBodyXml("senedd", SENEDD_MEMBERS_URL));
}

/** The Northern Ireland Assembly's sitting members. */
export async function niAssemblyMembersNow(): Promise<OfficialMember[]> {
  const [members, contacts] = await Promise.all([
    devolvedBodyJson("ni-assembly", NI_MEMBERS_URL),
    devolvedBodyJson("ni-assembly", NI_CONTACTS_URL),
  ]);
  return niAssemblyMembers(members, contacts);
}

/**
 * What Wikidata says of a body's members, by the ID their body gives them:
 * `read` asks it of their IDs as Wikidata keeps them, by its property for
 * them, and gives each answer by that ID. Only those Wikidata knows.
 */
async function byMember<T>(
  body: Body,
  ids: number[],
  read: (property: string, values: string[]) => Promise<Map<string, T>>,
): Promise<Map<number, T>> {
  if (ids.length === 0) return new Map();
  const theirs =
    body === "scottish-parliament"
      ? theyWorkForYouIds(await wikidataJson(THEYWORKFORYOU_PEOPLE))
      : new Map(ids.map((id) => [id, String(id)]));
  const property = body === "scottish-parliament" ? WIKIDATA_IDS.theyWorkForYou : WIKIDATA_IDS[body];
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

const ask = (sparql: string) => wikidataAnswer(WIKIDATA_QUERY, sparql);

/** Senedd members' genders and surnames, by the ID the Senedd gives them. */
export async function seneddPeople(ids: number[]): Promise<Map<number, WikidataPerson>> {
  return byMember("senedd", ids, async (property, values) => peopleIn(await ask(peopleQuery(property, values))));
}

/** MSPs' genders and surnames, by the ID the Scottish Parliament gives them, through TheyWorkForYou's. */
export async function mspPeople(ids: number[]): Promise<Map<number, WikidataPerson>> {
  return byMember("scottish-parliament", ids, async (property, values) =>
    peopleIn(await ask(peopleQuery(property, values))),
  );
}

/** Which of a body's members Wikidata calls Sir or Dame, by the ID their body gives them. */
export async function memberHonours(body: Body, ids: number[]): Promise<Map<number, Honour>> {
  return byMember(body, ids, async (property, values) => honoursIn(await ask(honoursQuery(property, values))));
}

// Members' genders, and surnames where it has them, from Wikidata
// (https://query.wikidata.org/, no key needed), for the salutations of
// members whose body's list gives them neither a title nor a gender
// (lib/politicians/salutation.ts); and which members of every body are Sir
// or Dame, which no body's list says, for the imports to check their
// salutations by. A member is found by an ID, never by name, as their
// body's definition says (`wikidata` in ./body-definition.ts): the ID
// their body gives them, as Wikidata keeps it; or their TheyWorkForYou
// ID, which TheyWorkForYou's people data links to the ID their body gives
// them, as an MSP's is. Gender is read to choose Mr or Ms, and never kept.
// ./official-lists.server.ts asks for them, through the binding
// (lib/server/outside-services/wikidata.server.ts).

import { z } from "zod";
import type { Honour } from "./import-changes";
import type { Gender } from "./salutation";

export const WIKIDATA_QUERY = "https://query.wikidata.org/sparql";

/** TheyWorkForYou's people, each with the IDs other sources give them (mySociety's parlparse). */
export const THEYWORKFORYOU_PEOPLE = "https://raw.githubusercontent.com/mysociety/parlparse/master/members/people.json";

/** A member's gender and surname, as Wikidata has them. */
export type WikidataPerson = { gender: Gender; surname?: string };

/** Wikidata's items for men and women, trans men and trans women among them. */
const GENDERS: Record<string, Gender> = {
  Q6581097: "male",
  Q2449503: "male",
  Q6581072: "female",
  Q1052281: "female",
};

/** The SPARQL that finds the people with these IDs, by Wikidata's property for them. */
export function peopleQuery(property: string, ids: string[]): string {
  const values = ids.map((id) => JSON.stringify(id)).join(" ");
  return `SELECT ?id ?gender ?surname WHERE {
  VALUES ?id { ${values} }
  ?person wdt:${property} ?id .
  OPTIONAL { ?person wdt:P21 ?gender }
  OPTIONAL { ?person wdt:P734 ?family . ?family rdfs:label ?surname . FILTER(lang(?surname) = "en") }
}`;
}

/** A value in one of Wikidata's answers. */
const VALUE = z.object({ value: z.string() });

/** What Wikidata answers to peopleQuery. */
export const PEOPLE = z.object({
  results: z.object({
    bindings: z.array(
      z.object({
        id: VALUE,
        /** None for someone Wikidata has no gender for. */
        gender: VALUE.optional(),
        /** None for someone Wikidata has no surname for. */
        surname: VALUE.optional(),
      }),
    ),
  }),
});

/** Each person in a query's answer (peopleQuery), by the ID they were found by. */
export function peopleIn({ results: { bindings } }: z.infer<typeof PEOPLE>): Map<string, WikidataPerson> {
  const people = new Map<string, WikidataPerson>();
  for (const b of bindings) {
    const known = people.get(b.id.value);
    const item = b.gender?.value.split("/").pop();
    people.set(b.id.value, {
      gender: known?.gender ?? (item === undefined ? undefined : (GENDERS[item] ?? "other")),
      surname: known?.surname ?? b.surname?.value,
    });
  }
  return people;
}

/** Wikidata's items for the honorific prefixes (P511) a salutation takes: Sir and Dame. */
const HONOURS: Record<string, Honour> = { Q209690: "Sir", Q901407: "Dame" };

/** The SPARQL that finds which of the people with these IDs Wikidata calls Sir or Dame. */
export function honoursQuery(property: string, ids: string[]): string {
  const values = ids.map((id) => JSON.stringify(id)).join(" ");
  const honours = Object.keys(HONOURS)
    .map((item) => `wd:${item}`)
    .join(" ");
  return `SELECT ?id ?honour WHERE {
  VALUES ?id { ${values} }
  VALUES ?honour { ${honours} }
  ?person wdt:${property} ?id ; wdt:P511 ?honour .
}`;
}

/** What Wikidata answers to honoursQuery. */
export const HONOURED = z.object({
  results: z.object({ bindings: z.array(z.object({ id: VALUE, honour: VALUE })) }),
});

/** Each honour in a query's answer (honoursQuery), by the ID its holder was found by. */
export function honoursIn({ results: { bindings } }: z.infer<typeof HONOURED>): Map<string, Honour> {
  return new Map(
    bindings.flatMap((b) => {
      const honour = HONOURS[b.honour.value.replace(/^.*\//, "")];
      return honour ? [[b.id.value, honour] as const] : [];
    }),
  );
}

/** TheyWorkForYou's people data, as far as we read it. */
export const THEYWORKFORYOU = z.object({
  persons: z.array(
    z.object({
      id: z.string(),
      /** None for someone no other source gives an ID. */
      identifiers: z
        // Some are numbers, such as those under the Scottish Parliament's scheme, and some are text.
        .array(z.object({ scheme: z.string(), identifier: z.union([z.string(), z.number()]) }))
        .optional(),
    }),
  ),
});

/**
 * Each member's TheyWorkForYou ID (the number at the end of theirs), by the
 * ID their body gives them, which TheyWorkForYou keeps under `scheme`:
 * "scotparl_id" for the Scottish Parliament's.
 */
export function theyWorkForYouIds({ persons }: z.infer<typeof THEYWORKFORYOU>, scheme: string): Map<number, string> {
  return new Map(
    persons.flatMap((p) => {
      const theirs = p.identifiers?.find((i) => i.scheme === scheme)?.identifier;
      return theirs ? [[Number(theirs), p.id.split("/").pop()!] as const] : [];
    }),
  );
}

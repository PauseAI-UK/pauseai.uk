import { describe, expect, it } from "vitest";
import { POLITICIAN_IMPORT_JOBS } from "@/lib/import-runs";
import { BODIES, HOUSES, houseDefinition } from "@/lib/politician-houses";
import {
  NI_ASSEMBLY,
  PARLIAMENT_MEMBERS,
  SCOTTISH_PARLIAMENT,
  SENEDD_MEMBERS,
} from "@/lib/server/fixtures/politician-lists";
import { BODY_DEFINITIONS, BODY_JOBS, bodyOfJob } from "./bodies";
import { POLITICIAN_PHOTO_HOSTS } from "./photo-hosts";
import { officialProfile } from "./official-profiles";

const NOW = new Date("2026-11-13T12:00:00Z");

/** What each body's lists answer in a fixture build, in its lists' order. */
const ANSWERS = {
  parliament: [PARLIAMENT_MEMBERS.Commons, PARLIAMENT_MEMBERS.Lords],
  "scottish-parliament": BODY_DEFINITIONS["scottish-parliament"].lists.map(
    ({ url }) => SCOTTISH_PARLIAMENT[url.split("/").pop()!],
  ),
  senedd: [SENEDD_MEMBERS],
  "ni-assembly": [NI_ASSEMBLY.members, NI_ASSEMBLY.contacts],
};

/** The members a body's definition reads from those answers, each first of its list's shape, as the import reads them. */
function read(body: (typeof BODIES)[number]) {
  const { lists } = BODY_DEFINITIONS[body];
  return BODY_DEFINITIONS[body].members(
    lists.map(({ shape }, i) => shape.parse(ANSWERS[body][i])),
    NOW,
  );
}

describe("each body's definition", () => {
  it("is filed under its own name, and has a job of its own, each a body's import", () => {
    for (const body of BODIES) expect(BODY_DEFINITIONS[body].body).toBe(body);
    expect([...BODY_JOBS].sort()).toEqual([...POLITICIAN_IMPORT_JOBS].sort());
    for (const body of BODIES) expect(bodyOfJob(BODY_DEFINITIONS[body].job)).toBe(body);
    expect(bodyOfJob("import-luma")).toBeUndefined();
  });

  it("has the houses that say they're its own, every house with a body being one body's", () => {
    expect(BODY_DEFINITIONS.parliament.houses).toEqual(["commons", "lords"]);
    const theirs = BODIES.flatMap((body) => BODY_DEFINITIONS[body].houses);
    expect(theirs.sort()).toEqual(HOUSES.filter((house) => houseDefinition(house).body !== null).sort());
  });

  it("names its lists by secure addresses, an answer for each of which makes its members", () => {
    for (const body of BODIES) {
      const { lists } = BODY_DEFINITIONS[body];
      expect(lists.length, body).toBe(ANSWERS[body].length);
      for (const list of lists) expect(list.url, body).toMatch(/^https:\/\//);
    }
  });

  it("reads its members from its lists' answers, each into one of its houses, by the ID it gives them", () => {
    expect(read("parliament").map((m) => [m.house, m.name])).toEqual([
      ["commons", "Ms Dora Dummy"],
      ["commons", "Polly Placeholder"],
      ["commons", "Mo Example"],
      ["lords", "Lord Seedling of Example"],
    ]);
    expect(read("scottish-parliament").map((m) => m.name)).toEqual(["Morag Example"]);
    expect(read("senedd").map((m) => m.name)).toEqual(["Gwen Example"]);
    expect(read("ni-assembly").map((m) => m.name)).toEqual(["Aoife Example"]);
    for (const body of BODIES) {
      for (const member of read(body)) {
        expect(BODY_DEFINITIONS[body].houses, member.name).toContain(member.house);
        expect(Number.isInteger(member.officialId), member.name).toBe(true);
      }
    }
  });

  it("keeps a member's photo only from one of its own photo hosts, which are the hosts a page may show", () => {
    for (const body of BODIES) {
      const { photoHosts } = BODY_DEFINITIONS[body];
      expect(photoHosts.length, body).toBeGreaterThan(0);
      const photos = read(body).flatMap((member) => member.photo ?? []);
      expect(photos.length, body).toBeGreaterThan(0);
      for (const photo of photos) expect(photoHosts, photo).toContain(new URL(photo).hostname);
    }
    // Every host next.config.ts allows is some body's, and every body's is allowed.
    expect([...POLITICIAN_PHOTO_HOSTS].sort()).toEqual(
      BODIES.flatMap((body) => BODY_DEFINITIONS[body].photoHosts).sort(),
    );
    expect(new Set(POLITICIAN_PHOTO_HOSTS).size).toBe(POLITICIAN_PHOTO_HOSTS.length);
  });

  it("records a title for a member only where its list has titles, and otherwise leaves the salutation to be made", () => {
    for (const body of BODIES) {
      const { salutations } = BODY_DEFINITIONS[body];
      const members = read(body);
      const titled = members.filter((member) => member.titled);
      if (salutations.titles === null) {
        expect(titled, body).toEqual([]);
        expect(members.map((member) => member.salutation)).toEqual(members.map(() => null));
        // With no title, a gender is all there is, and its list has none.
        expect(salutations.genders, body).toBe("wikidata");
      } else expect(titled.length, body).toBeGreaterThan(0);
    }
  });

  it("gives every member a page on its site, by their ID or their name, in each of its houses", () => {
    for (const body of BODIES) {
      const definition = BODY_DEFINITIONS[body];
      const page = definition.profile({ officialId: 12345, name: "Morag Example" });
      expect(page, body).toMatch(/^https:\/\/.*(12345|morag-example)/);
      for (const house of definition.houses) {
        expect(officialProfile({ house, officialId: 12345, name: "Morag Example" })).toBe(page);
      }
    }
  });

  it("says how Wikidata finds its members: by a property, and through TheyWorkForYou or not", () => {
    for (const body of BODIES) expect(BODY_DEFINITIONS[body].wikidata.property, body).toMatch(/^P\d+$/);
    expect(BODIES.filter((body) => BODY_DEFINITIONS[body].wikidata.theyWorkForYouScheme !== null)).toEqual([
      "scottish-parliament",
    ]);
  });
});

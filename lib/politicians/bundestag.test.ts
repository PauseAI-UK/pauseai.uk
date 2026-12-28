import { describe, expect, it } from "vitest";
import {
  bundestagAddress,
  bundestagMembers,
  membersForWahlkreise,
  type Mandate,
  type MandateHolder,
} from "./bundestag";

const NOW = new Date("2026-12-28T12:00:00Z");

/** A sitting member's mandate, who won Köln I, but for `changes`. */
function mandate(id: number, seat: Partial<Mandate["electoral_data"]> = {}, end_date: string | null = null): Mandate {
  return {
    politician: { id },
    start_date: "2025-03-25",
    end_date,
    electoral_data: {
      constituency: { label: "92 - Köln I (Bundestag 2025 - 2029)" },
      electoral_list: { label: "Landesliste Nordrhein-Westfalen (Bundestag 2025 - 2029)" },
      mandate_won: "constituency",
      ...seat,
    },
  };
}

function holder(id: number, last_name = "Example", changes: Partial<MandateHolder> = {}): MandateHolder {
  return {
    id,
    label: `Erika ${last_name}`,
    first_name: "Erika",
    last_name,
    sex: "f",
    field_title: null,
    party: { label: "Example Party" },
    ...changes,
  };
}

const LIST_ONLY = { constituency: null, mandate_won: "list" } as const;

/** One member, from their mandate and themselves. */
const member = (seat: Partial<Mandate["electoral_data"]> = {}, changes: Partial<MandateHolder> = {}) =>
  bundestagMembers([mandate(1, seat)], [holder(1, "Example", changes)], NOW)[0];

describe("the Bundestag's members", () => {
  it("are those sitting, each with their Wahlkreis, its Land and how they won", () => {
    expect(bundestagMembers([mandate(1), mandate(2, {}, "2026-07-19")], [holder(1), holder(2)], NOW)).toEqual([
      {
        officialId: 1,
        name: "Erika Example",
        surname: "Example",
        salutation: "Frau Example",
        email: "erika.example@bundestag.de",
        party: "Example Party",
        wahlkreis: 92,
        land: "NW",
        direct: true,
      },
    ]);
  });

  it("are still those who leave on a day to come, up to that day", () => {
    const leaving = [mandate(1, {}, "2027-01-31"), mandate(2, {}, "2026-12-28"), mandate(3, {}, "2026-12-27")];
    const sitting = bundestagMembers(leaving, [holder(1), holder(2), holder(3)], NOW);
    expect(sitting.map((each) => each.officialId)).toEqual([1, 2]);
  });

  it("aren't yet those who take their seat on a day to come", () => {
    const starting = [
      { ...mandate(1), start_date: "2026-12-29" },
      { ...mandate(2), start_date: "2026-12-28" },
      { ...mandate(3), start_date: null },
    ];
    const on = (now: Date) =>
      bundestagMembers(starting, [holder(1), holder(2), holder(3)], now).map((each) => each.officialId);
    expect(on(NOW)).toEqual([2, 3]);
    // Already the 29th in Germany.
    expect(on(new Date("2026-12-28T23:30:00Z"))).toEqual([1, 2, 3]);
  });

  it("have the Wahlkreis they lost, where a list elected them, at the election or since", () => {
    expect(member({ mandate_won: "list" })).toMatchObject({ wahlkreis: 92, direct: false });
    expect(member({ mandate_won: "moved_up" })).toMatchObject({ wahlkreis: 92, direct: false });
  });

  it("have their list's Land where they stood in no Wahlkreis, if it's given", () => {
    expect(member(LIST_ONLY)).toMatchObject({ wahlkreis: null, land: "NW" });
    expect(member({ ...LIST_ONLY, electoral_list: null })).toMatchObject({ wahlkreis: null, land: null });
    expect(member({ ...LIST_ONLY, electoral_list: { label: "Landesliste Atlantis (Bundestag)" } }).land).toBeNull();
  });

  it("are addressed by their title and gender, or not at all where it doesn't say", () => {
    expect(member({}, { field_title: "Prof. Dr.", last_name: "von Example" }).salutation).toBe(
      "Frau Prof. Dr. von Example",
    );
    expect(member({}, { sex: "m" }).salutation).toBe("Herr Example");
    expect(member({}, { sex: "d" }).salutation).toBeNull();
    expect(member({}, { sex: null }).salutation).toBeNull();
    expect(member({}, { sex: null, field_title: "Dr." }).salutation).toBe("Dr. Example");
  });

  it("have their party without its soft hyphen, or none", () => {
    expect(member({}, { party: { label: "BÜNDNIS 90/\u00ADDIE GRÜNEN" } }).party).toBe("BÜNDNIS 90/DIE GRÜNEN");
    expect(member({}, { party: null }).party).toBe("");
  });

  it("are refused where the answer isn't as we know it", () => {
    expect(() => member({ constituency: { label: "300 - Neu (Bundestag 2029 - 2033)" } })).toThrow(
      "no Wahlkreis we know",
    );
    expect(() => member({ constituency: { label: "Köln I" } })).toThrow("has no Wahlkreis's number");
    expect(() => bundestagMembers([mandate(1)], [], NOW)).toThrow("not the politician");
  });
});

describe("a member's address at the Bundestag", () => {
  it.each([
    ["Jörg", "Größe", "joerg.groesse"],
    ["Zoë", "Işıkçı", "zoe.isikci"],
    ["Anna-Lena", "Beispiel-Muster", "anna-lena.beispiel-muster"],
    ["Max Erich", "Muster", "max.muster"],
    ["Eva", "von der Muster", "eva.muster"],
    ["Omar", "Beispiel Muster", "omar.beispielmuster"],
    ["Eva", "von und zu Muster", "eva.muster"],
    ["Małgorzata", "Sørensen", "malgorzata.soerensen"],
    ["Ed.", "O'Muster", "ed.omuster"],
  ])("of %s %s is %s@", (first_name, last_name, local) => {
    expect(bundestagAddress({ first_name, last_name })).toBe(`${local}@bundestag.de`);
  });

  it("spells an umlaut the same however it's encoded", () => {
    expect(bundestagAddress({ first_name: "Jo\u0308rg", last_name: "Muster" })).toBe("joerg.muster@bundestag.de");
  });
});

describe("a name no address can be made for", () => {
  it.each([
    ["", "Muster"],
    ["Eva", "von"],
    ["Ева", "Muster"],
  ])("is refused: %s %s", (first_name, last_name) => {
    expect(() => bundestagAddress({ first_name, last_name })).toThrow("No address can be made");
  });
});

describe("the members offered for a Wahlkreis", () => {
  const kiel = { label: "5 - Kiel (Bundestag 2025 - 2029)" };
  const members = bundestagMembers(
    [
      mandate(1, { mandate_won: "list" }),
      mandate(2, { mandate_won: "list" }),
      mandate(3),
      mandate(4, { constituency: kiel }),
      mandate(5, LIST_ONLY),
    ],
    [
      holder(1, "Zeder"),
      holder(2, "Öhm", { party: { label: "Left Out" } }),
      holder(3, "Winner"),
      holder(4, "Kieler", { party: { label: "Left Out" } }),
      holder(5, "Liste"),
    ],
    NOW,
  );
  const offered = (numbers: number[], leftOut: string[] = []) =>
    membersForWahlkreise(numbers, members, leftOut).map((each) => ({
      ...each,
      members: each.members.map((m) => m.surname),
    }));

  it("are the one it elected, then those who stood there, by surname as German sorts it", () => {
    expect(offered([92])).toEqual([
      { name: "Köln I", members: ["Winner", "Öhm", "Zeder"], wholeLand: false, someLeftOut: false },
    ]);
  });

  it("are refused for a number that's no Wahlkreis", () => {
    expect(() => offered([300])).toThrow("300 is no Wahlkreis we know");
  });

  it("are given for each Wahlkreis a postcode reaches into", () => {
    expect(offered([5, 92]).map((each) => each.name)).toEqual(["Kiel", "Köln I"]);
  });

  it("are all of its Land's where no member stood there, those only on a list too", () => {
    expect(offered([93])).toEqual([
      { name: "Köln II", members: ["Liste", "Öhm", "Winner", "Zeder"], wholeLand: true, someLeftOut: false },
    ]);
  });

  it("leave out a party's, and say so only where one would have been there", () => {
    expect(offered([92], ["Left Out"])).toEqual([
      { name: "Köln I", members: ["Winner", "Zeder"], wholeLand: false, someLeftOut: true },
    ]);
    expect(offered([5], ["Left Out"])[0].members).toEqual([]);
    expect(membersForWahlkreise([92], members.slice(2), ["Left Out"])[0].someLeftOut).toBe(false);
  });

  it("are the Land's where all who stood there are left out", () => {
    const kielers = bundestagMembers(
      [mandate(6, { constituency: { label: "6 - Plön – Neumünster (Bundestag 2025 - 2029)" } })],
      [holder(6, "Ploener")],
      NOW,
    );
    expect(membersForWahlkreise([5], [...members, ...kielers], ["Left Out"])).toEqual([
      { name: "Kiel", members: kielers, wholeLand: true, someLeftOut: true },
    ]);
  });

  it("are refused for a party no member is in, as its name may have changed", () => {
    expect(() => offered([92], ["Renamed"])).toThrow("No member is in Renamed");
  });

  it("are sorted by surname without its particles", () => {
    const sorted = bundestagMembers(
      [mandate(7, { mandate_won: "list" }), mandate(8, { mandate_won: "list" })],
      [holder(7, "Otto"), holder(8, "von Notz")],
      NOW,
    );
    expect(membersForWahlkreise([92], sorted, [])[0].members.map((m) => m.surname)).toEqual(["von Notz", "Otto"]);
  });
});

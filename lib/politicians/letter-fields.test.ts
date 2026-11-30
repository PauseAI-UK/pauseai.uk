import { describe, expect, it } from "vitest";
import { politiciansCopy } from "./copy";
import {
  fieldName,
  POLITICIAN_FIELDS,
  politicianFields,
  politicianLabels,
  politicianValues,
  type FieldPolitician,
} from "./letter-fields";

const words = politiciansCopy.fields;

const polly: FieldPolitician = {
  salutation: "Ms Placeholder",
  name: "Polly Placeholder MP",
  constituency: "Exampleton North",
  party: "Labour",
  house: "commons",
};

describe("a politician's fields in a letter to them", () => {
  const toThem = { fields: POLITICIAN_FIELDS };

  it("are named and labelled as their own", () => {
    expect(politicianFields(toThem)).toEqual([
      { id: "salutation", label: words.salutation },
      { id: "name", label: words.name },
      { id: "constituency", label: words.constituency },
      { id: "party", label: words.party },
      { id: "house", label: words.house },
    ]);
  });

  it("are filled in with theirs, the house in words", () => {
    expect(politicianValues(toThem, polly)).toEqual({
      salutation: "Ms Placeholder",
      name: "Polly Placeholder MP",
      constituency: "Exampleton North",
      party: "Labour",
      house: politiciansCopy.houses.commons,
    });
  });

  it("leave a constituency blank for a politician with none", () => {
    expect(politicianValues(toThem, { ...polly, constituency: null, house: "lords" })).toMatchObject({
      constituency: "",
      house: politiciansCopy.houses.lords,
    });
  });
});

describe("a politician's fields in a letter that names someone else too", () => {
  it("say the name is the MP's", () => {
    expect(politicianLabels({ fields: ["salutation", "name"], othersNamed: true })).toEqual({
      salutation: words.salutation,
      name: politiciansCopy.mpNameField,
    });
  });

  it("are named with whose they are in a letter to someone else, and filled in from those fields alone", () => {
    const theirMp = { fields: ["name", "constituency"], whose: "mp", othersNamed: true } as const;
    expect(fieldName(theirMp, "constituency")).toBe("mpConstituency");
    expect(politicianLabels(theirMp)).toEqual({
      mpName: politiciansCopy.mpNameField,
      mpConstituency: words.constituency,
    });
    expect(politicianValues(theirMp, { name: "Sam Taylor", constituency: "Exampleton North" })).toEqual({
      mpName: "Sam Taylor",
      mpConstituency: "Exampleton North",
    });
  });
});

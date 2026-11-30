import { describe, expect, it } from "vitest";
import { mailingsCopy } from "./copy";
import { answerLabels, conditionLabels, partFor } from "./fields";

const copy = mailingsCopy.mailingEditor;

describe("partFor", () => {
  const labels = { "edm:signed": "signed the EDM", "!mp:edm:signed": "have an MP who hasn't signed the EDM" };

  it("says who a part is for, or who all but are, by the condition's words, or its ID with none", () => {
    expect(partFor("edm:signed", labels)).toBe(copy.onlyForLabel("signed the EDM"));
    expect(partFor("!edm:signed", labels)).toBe(copy.exceptLabel("signed the EDM"));
    expect(partFor("gala:going", labels)).toBe(copy.onlyForLabel("gala:going"));
  });

  it("says Except as who it's for, for a condition with its own words for that", () => {
    expect(partFor("!mp:edm:signed", labels)).toBe(copy.onlyForLabel("have an MP who hasn't signed the EDM"));
  });
});

describe("conditionLabels", () => {
  it("is each condition's words, and Except's words, for one with its own", () => {
    expect(
      conditionLabels([
        { id: "a", label: "did A" },
        { id: "b", label: "did B", notLabel: "didn't do B" },
      ]),
    ).toEqual({ a: "did A", b: "did B", "!b": "didn't do B" });
  });
});

describe("answerLabels", () => {
  it("words each answer an ask's kind allows, then the Ask filter's other levels, by the ask's kind", () => {
    const labels = answerLabels([
      { slug: "edm", title: "the EDM", kind: "letter" },
      { slug: "gala", title: "the gala", kind: "event" },
    ]);
    expect(labels["edm:signed"]).toBe(copy.answered(copy.answerWords.signed, "the EDM"));
    expect(labels["edm:never"]).toBe(copy.answered(copy.levelWords.letter.never, "the EDM"));
    expect(labels["gala:going"]).toBe(copy.answered(copy.answerWords.going, "the gala"));
    expect(labels["gala:asked"]).toBe(copy.answered(copy.levelWords.event.asked, "the gala"));
    // Only the answers its kind allows.
    expect(labels["edm:going"]).toBeUndefined();
    expect(Object.keys(labels)).toHaveLength(14);
  });
});

import { describe, expect, it } from "vitest";
import {
  HONOUR_LETTERS,
  MEMBER_LETTERS,
  oneOf,
  OWN_RANKS,
  PEER_RANKS,
  PERSONAL_TITLES,
  personalTitle,
  RANK_WORDS,
  STYLE_WORDS,
  TITLE_WORDS,
  withoutLetters,
} from "./politician-names";

describe("a personal title", () => {
  it("is read whatever its case, with or without a dot, and in full when written short", () => {
    expect(personalTitle("Mr")).toBe("Mr");
    expect(personalTitle("mr.")).toBe("Mr");
    expect(personalTitle(" DAME ")).toBe("Dame");
    expect(personalTitle("sir")).toBe("Sir");
    expect(personalTitle("Prof")).toBe("Professor");
    expect(personalTitle("prof.")).toBe("Professor");
    expect(personalTitle("Professor")).toBe("Professor");
    for (const title of PERSONAL_TITLES) expect(personalTitle(title)).toBe(title);
  });

  it("is no other word: a name, a rank, a style or nothing", () => {
    expect(personalTitle("Meg")).toBeUndefined();
    expect(personalTitle("Lord")).toBeUndefined();
    expect(personalTitle("Rt")).toBeUndefined();
    expect(personalTitle("")).toBeUndefined();
  });
});

describe("the words around a name", () => {
  it("list each once, so no word is both a title and a rank, or two houses' letters", () => {
    const before = [...STYLE_WORDS, ...TITLE_WORDS, ...RANK_WORDS];
    expect(new Set(before).size).toBe(before.length);
    const after = [...MEMBER_LETTERS, ...HONOUR_LETTERS];
    expect(new Set(after).size).toBe(after.length);
  });

  it("have every rank a peer's name starts with: those written to as Lord or Lady, and those with a way of their own", () => {
    expect(RANK_WORDS).toEqual([...PEER_RANKS.Lord, ...PEER_RANKS.Lady, ...OWN_RANKS]);
    expect(RANK_WORDS).toEqual(expect.arrayContaining(["Marquess", "Marchioness", "Baron", "Archbishop"]));
  });

  it("have every house's letters after a member's name, the Senedd's in English and in Welsh", () => {
    expect(MEMBER_LETTERS).toEqual(["MP", "MSP", "MS", "AS", "MLA"]);
  });
});

describe("oneOf", () => {
  it("tries a longer word before one it starts with, and reads each word as it's written", () => {
    expect(oneOf(["MS", "MSP", "MP"])).toBe("MSP|MS|MP");
    expect(new RegExp(`^(?:${oneOf(["MS", "MSP"])})`).exec("MSP")![0]).toBe("MSP");
    expect(oneOf(["a.b", "c"])).toBe("a\\.b|c");
  });
});

describe("withoutLetters", () => {
  it("takes the letters after a name off it, each of them, and nothing else", () => {
    expect(withoutLetters("Steve Bayliss MS", ["MS", "AS"])).toBe("Steve Bayliss");
    expect(withoutLetters("Rhun ap Iorwerth AS", ["MS", "AS"])).toBe("Rhun ap Iorwerth");
    expect(withoutLetters("Sam Example MS AS ", ["MS", "AS"])).toBe("Sam Example");
    expect(withoutLetters("Thomas", ["MS", "AS"])).toBe("Thomas");
    expect(withoutLetters("Sam Example MP", ["MS", "AS"])).toBe("Sam Example MP");
  });
});

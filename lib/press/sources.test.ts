import { describe, expect, it } from "vitest";
import {
  KINDS,
  namesUs,
  readSources,
  SOURCE_KINDS,
  SOURCES_ANSWER,
  sourcesPrompt,
  TIER_UNKNOWN,
  TIERS,
  type Source,
} from "./sources";

const SOURCES: Source[] = [
  { site: "examplegazette.co.uk", name: "The Example Gazette" },
  { site: "examplewire.com", name: "Example Wire" },
];
const OUTLETS = ["The Example Gazette", "TIME"];

it("sourcesPrompt lists the outlets, and each source by its place in the list", () => {
  const prompt = sourcesPrompt(SOURCES, OUTLETS);
  expect(JSON.parse(/<outlets>(.*)<\/outlets>/.exec(prompt)![1])).toEqual(OUTLETS);
  expect(JSON.parse(/<sources>(.*)<\/sources>/.exec(prompt)![1])).toEqual([
    { id: "0", name: "The Example Gazette", site: "examplegazette.co.uk" },
    { id: "1", name: "Example Wire", site: "examplewire.com" },
  ]);
});

it("the schema asks for a kind, an outlet and a reason for each source, and each kind has a tier", () => {
  const { shape } = SOURCES_ANSWER.shape.sources.element;
  expect(Object.keys(shape)).toEqual(["id", "kind", "sameAs", "why"]);
  expect(shape.kind.options).toEqual([...SOURCE_KINDS, "unknown"]);
  for (const kind of SOURCE_KINDS) expect(TIERS).toContain(KINDS[kind]);
  // News agencies are worth as much as major news, whoever owns them; a government's own papers are worth nothing.
  expect([KINDS["news-agency"], KINDS["state-media"]]).toEqual([2, 4]);
  expect(TIERS).toContain(TIER_UNKNOWN);
});

describe("readSources", () => {
  type Answer = Parameters<typeof readSources>[0];

  it("keeps a judgement for each source answered for, with its site, kind and the tier it has, outlet and reason", () => {
    const answer: Answer = {
      sources: [
        { id: "0", kind: "uk-regional", sameAs: "The Example Gazette", why: "A local paper." },
        { id: "1", kind: "aggregator", sameAs: null, why: "A wire's copies." },
      ],
    };
    expect(readSources(answer, SOURCES, OUTLETS)).toEqual([
      {
        site: "examplegazette.co.uk",
        kind: "uk-regional",
        tier: 3,
        sameAs: "The Example Gazette",
        reason: "A local paper.",
      },
      { site: "examplewire.com", kind: "aggregator", tier: 4, sameAs: null, reason: "A wire's copies." },
    ]);
  });

  it("gives no kind or tier for one Claude didn't know", () => {
    const answer: Answer = { sources: [{ id: "0", kind: "unknown", sameAs: null, why: "" }] };
    expect(readSources(answer, SOURCES, OUTLETS)[0]).toMatchObject({ kind: null, tier: null });
  });

  it("gives no outlet for one that isn't on the list", () => {
    const sameAs = ["The Times", "time"].map(
      (outlet) =>
        readSources({ sources: [{ id: "0", kind: "uk-national", sameAs: outlet, why: "" }] }, SOURCES, OUTLETS)[0]
          .sameAs,
    );
    expect(sameAs).toEqual([null, null]);
  });

  it("cuts a long reason short", () => {
    const answer: Answer = { sources: [{ id: "0", kind: "uk-national", sameAs: null, why: "a".repeat(400) }] };
    expect(readSources(answer, SOURCES, OUTLETS)[0].reason).toBe("a".repeat(300));
  });

  it("keeps the first answer for a source answered twice, and leaves out one not asked about", () => {
    const answer: Answer = {
      sources: [
        { id: "7", kind: "uk-national", sameAs: null, why: "Not asked." },
        { id: "1", kind: "aggregator", sameAs: null, why: "First." },
        { id: "1", kind: "uk-national", sameAs: null, why: "Second." },
      ],
    };
    expect(readSources(answer, SOURCES, OUTLETS)).toEqual([
      { site: "examplewire.com", kind: "aggregator", tier: 4, sameAs: null, reason: "First." },
    ]);
  });
});

describe("namesUs", () => {
  const people = ["Joseph Miller"];

  it("is true of a headline that names PauseAI, written as one word or two in capitals", () => {
    expect(namesUs("PauseAI protesters march on Whitehall", people)).toBe(true);
    expect(namesUs("Why PauseAI's members are worried", people)).toBe(true);
    expect(namesUs("Pause AI protesters march on Whitehall", people)).toBe(true);
    // "to" here ends another word.
    expect(namesUs("Police inquiry into Pause AI protest", people)).toBe(true);
  });

  it("is false of the phrase: after 'to', or not in capitals", () => {
    expect(namesUs("Experts call to Pause AI", people)).toBe(false);
    expect(namesUs("Experts Call To Pause AI", people)).toBe(false);
    expect(namesUs("Council votes to pause AI chatbot pilot", people)).toBe(false);
    expect(namesUs("Should we pause AI?", people)).toBe(false);
  });

  it("is true of a headline that names one of our people, whatever its case", () => {
    expect(namesUs("JOSEPH MILLER warns MPs", people)).toBe(true);
    expect(namesUs("Joseph Miller warns MPs", [])).toBe(false);
  });
});

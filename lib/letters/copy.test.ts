import { expect, it } from "vitest";
import { letterProblems, lettersCopy } from "./copy";

it("names a letter's page by whom it was from and to, and a supporter's letters' by who wrote them", () => {
  expect(lettersCopy.letters.oneTitle("Jane Smith", "Testy MP")).toContain("Jane Smith");
  expect(lettersCopy.letters.oneTitle("Jane Smith", "Testy MP")).toContain("Testy MP");
  expect(lettersCopy.letters.fromTitle("Jane Smith")).toContain("Jane Smith");
});

it("puts the number in the letters list's total", () => {
  expect(lettersCopy.letters.total(7)).toContain("7");
});

it("says which inbox the one-off emails are copied to", () => {
  expect(lettersCopy.allLetters.intro("policy@example.org")).toContain("policy@example.org");
});

it("names the letter, copy, relay or message a problem is about, each with a code of its own", () => {
  const said = [
    letterProblems.letterNotSent({ letter: 7 }),
    letterProblems.letterSentUnrecorded({ letter: 7 }),
    letterProblems.letterMayHaveGone({ letter: 7 }),
    letterProblems.copyNotSentYet({ letter: 7 }),
    letterProblems.copySentUnrecorded({ letter: 7 }),
    letterProblems.copyMayHaveGone({ letter: 7 }),
    letterProblems.relayNotSentYet({ relay: 7 }),
    letterProblems.relaySentUnrecorded({ relay: 7 }),
    letterProblems.relayMayHaveGone({ relay: 7 }),
  ];
  for (const { what } of said) expect(what).toContain("7");
  expect(new Set(said.map(({ what }) => what)).size).toBe(said.length);
  expect(new Set(said.map(({ code }) => code)).size).toBe(said.length);
});

it("names a copy or a relay marked uncertain, each by itself, as something for staff to tidy", () => {
  expect(letterProblems.copyUncertain({ letter: 12 })).toMatchObject({
    what: "The supporter's copy of letter 12 may have been sent, and needs checking in the letters inbox's Sent folder",
    tone: "amber",
    values: { letter: 12 },
  });
  expect(letterProblems.relayUncertain({ relay: 3 })).toMatchObject({
    what: "Relay 3 may have been sent, and needs checking in the letters inbox's Sent folder",
    tone: "amber",
    values: { relay: 3 },
  });
});

it("names the letters marked uncertain, one, two or more, as something for staff to tidy", () => {
  const said = (...letters: number[]) => letterProblems.lettersUncertain({ letters });
  expect(said(12).what).toBe("Letter 12 may have been sent, and needs checking in the letters inbox's Sent folder");
  expect(said(12, 15).what).toBe(
    "Letters 12 and 15 may have been sent, and need checking in the letters inbox's Sent folder",
  );
  expect(said(12, 15, 18).what).toBe(
    "Letters 12, 15 and 18 may have been sent, and need checking in the letters inbox's Sent folder",
  );
  expect(said(12, 15)).toMatchObject({ tone: "amber", values: { letters: [12, 15] } });
});

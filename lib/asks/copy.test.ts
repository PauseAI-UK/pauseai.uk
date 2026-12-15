import { expect, it } from "vitest";
import { ASK_STATUSES, INVITED } from "./asks";
import { asksCopy, recordedAnswerWord, standingWord } from "./copy";

it("names the ask being edited", () => {
  expect(asksCopy.asks.editTitle("Winter reception")).toContain("Winter reception");
});

it("says where someone stands on an ask: their answer, or by its kind that they were asked or never were", () => {
  expect(standingWord("going", "event")).toBe(asksCopy.statuses.going);
  expect(standingWord("declined", "letter")).toBe(asksCopy.statuses.declined);
  expect(standingWord(INVITED, "event")).toBe(asksCopy.invited.event);
  expect(standingWord(INVITED, "letter")).toBe(asksCopy.invited.letter);
  expect(standingWord(null, "letter")).toBe(asksCopy.neverAsked.letter);
  expect(standingWord(null, "event")).toBe(asksCopy.neverAsked.event);
});

it("says an answer the audit log recorded in words, and one no ask allows as it was recorded", () => {
  expect(recordedAnswerWord("going")).toBe(asksCopy.statuses.going);
  expect(recordedAnswerWord("supports")).toBe("supports");
});

it("has words for every answer any kind of ask allows, and for being asked or never, in each kind's", () => {
  expect(Object.keys(asksCopy.statuses).sort()).toEqual([...new Set(Object.values(ASK_STATUSES).flat())].sort());
  const kinds = Object.keys(ASK_STATUSES).sort();
  expect(Object.keys(asksCopy.invited).sort()).toEqual(kinds);
  expect(Object.keys(asksCopy.neverAsked).sort()).toEqual(kinds);
});

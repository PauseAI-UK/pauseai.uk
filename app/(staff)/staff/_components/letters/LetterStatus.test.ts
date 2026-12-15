import { describe, expect, it } from "vitest";
import { statusOf } from "./LetterStatus";
import { lettersCopy } from "./copy";
import { LETTER_STATUSES, RECORDED_LETTER_EVENTS } from "@/lib/letters/status";

describe("statusOf", () => {
  it("says a status in words, or one nobody knows as it's stored", () => {
    expect(statusOf("replied")).toBe(lettersCopy.letters.status.replied);
    expect(statusOf("mislaid")).toBe("mislaid");
  });

  it("has words for every status a letter can have and every event its history can hold", () => {
    for (const status of [...LETTER_STATUSES, ...RECORDED_LETTER_EVENTS])
      expect(lettersCopy.letters.status).toHaveProperty(status);
  });
});

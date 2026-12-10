import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { pauseConNightsCopy as copy } from "@/lib/content/pauseai-uk/pausecon-nights";
import { checkPauseConNights, offeredNights } from "./pausecon-nights";

const OFFERED = ["2027-02-26", "2027-02-27", "2027-02-28"];
const jane = { emergency: "Sam Smith, 07700 900456", nights: ["2027-02-27"], confirm: true };

describe("offeredNights", () => {
  it("words each night by its day and date, the first and last with the organisers' notes", () => {
    expect(offeredNights(OFFERED, PAUSEAI_UK_ORGANISATION)).toEqual([
      { night: "2027-02-26", day: "Friday 26 February", note: copy.nights.first },
      { night: "2027-02-27", day: "Saturday 27 February", note: null },
      { night: "2027-02-28", day: "Sunday 28 February", note: copy.nights.last },
    ]);
  });

  it("gives a night alone no note, and none at all nothing", () => {
    expect(offeredNights(["2027-02-27"], PAUSEAI_UK_ORGANISATION)).toEqual([
      { night: "2027-02-27", day: "Saturday 27 February", note: null },
    ]);
    expect(offeredNights([], PAUSEAI_UK_ORGANISATION)).toEqual([]);
  });
});

describe("checkPauseConNights", () => {
  it("takes the nights offered that were ticked, in order, and each answer beside its question", () => {
    expect(
      checkPauseConNights(
        {
          ...jane,
          nights: ["2027-02-28", "2027-03-09", 7, "2027-02-26"],
          together: " Ali Khan ",
          access: "A ground floor room.",
        },
        OFFERED,
      ),
    ).toEqual({
      ok: true,
      nights: ["2027-02-26", "2027-02-28"],
      answers: [
        { question: copy.emergency.label, answer: "Sam Smith, 07700 900456" },
        { question: copy.together.label, answer: "Ali Khan" },
        { question: copy.access.label, answer: "A ground floor room." },
        { question: copy.confirm.label, answer: "Yes", fixed: true },
      ],
    });
  });

  it("leaves out the questions they needn't answer, left empty", () => {
    expect(checkPauseConNights({ ...jane, together: "", access: 4 }, OFFERED)).toMatchObject({
      ok: true,
      answers: [{ question: copy.emergency.label }, { question: copy.confirm.label }],
    });
  });

  it("says what's wrong with each answer it can't take", () => {
    expect(checkPauseConNights({}, OFFERED)).toEqual({
      ok: false,
      reason: "invalid",
      fields: { emergency: "missing", nights: "missing", confirm: "missing" },
    });
    expect(checkPauseConNights(null, OFFERED)).toMatchObject({ reason: "invalid" });
    expect(
      checkPauseConNights(
        { ...jane, emergency: "x".repeat(201), together: "a\u0007b", access: "x".repeat(3001), confirm: "yes" },
        OFFERED,
      ),
    ).toEqual({
      ok: false,
      reason: "invalid",
      fields: { emergency: "check", together: "long", access: "long", confirm: "missing" },
    });
    expect(checkPauseConNights({ ...jane, nights: "2027-02-27" }, OFFERED)).toMatchObject({
      fields: { nights: "missing" },
    });
  });
});

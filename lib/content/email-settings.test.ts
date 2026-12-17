import { expect, it } from "vitest";
import { FORMS } from "@/lib/supporters/forms";
import { emailSettingsCopy as copy, settingsDate } from "./email-settings";

it("says a date as a day, and nothing for none", () => {
  expect(settingsDate(new Date("2026-11-02T10:00:00Z"))).toBe("2 November 2026");
  expect(settingsDate(null)).toBe("");
});

it("words each reason that can be a topic's why", () => {
  const where = copy.sourceWords("march-2026-11");
  const worded = Object.values(copy.why.reasons).filter((words) => words !== null);
  for (const words of worded) expect(words(where, null, "PauseAI UK")).not.toBe("");
  expect(copy.sourceWords(null)).toBe("");
});

it("tells the person of a yes on one of our forms as the form does, and of any other as agreed where it was", () => {
  const where = copy.sourceWords("march-2026-11");
  expect(copy.why.reasons.asked(where, "march-2026-11")).toBe(FORMS["march-2026-11"].yesToThem);
  expect(copy.why.reasons.asked(where, "a-form-since-gone")).toContain(where);
  expect(copy.why.reasons.asked(where)).toContain(where);
});

it("names the organisation in the page's description", () => {
  expect(copy.start.description("Safe AI Alliance US")).toContain("Safe AI Alliance US");
});

import { expect, it } from "vitest";
import { publicText } from "@/lib/problems";
import { pressCopy, pressProblems } from "./copy";

it("sums up a survey's run, saying how many are left to read only when some are", () => {
  const all = pressCopy.job.result({ found: 6, read: 5, waiting: 2, left: 0 });
  expect(all).toMatch(/6.*5.*2/);
  expect(all).not.toContain("left");
  expect(pressCopy.job.result({ found: 6, read: 3, waiting: 1, left: 3 })).toMatch(/6.*3.*1.*3 left/);
});

it("gives each find in the email two lines: its outlet and headline, then its address", () => {
  expect(
    pressCopy.waiting.find({ outlet: "The Example Gazette", title: "Protesters march", url: "https://example.org/a" }),
  ).toEqual(["The Example Gazette: Protesters march", "https://example.org/a"]);
});

it("words the problems the survey reports, with their values", () => {
  expect(pressProblems.searchFailed({ after: publicText("2026-10-08") }).what).toContain("2026-10-08");
  expect(pressProblems.findNotRead({ find: 12 }).what).toContain("12");
  expect(pressProblems.googleBlocked().what).toContain("Google");
  expect(pressProblems.notJudged({ finds: 4 }).what).toContain("4");
});

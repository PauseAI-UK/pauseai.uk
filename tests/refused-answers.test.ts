import { expect, it, vi } from "vitest";
import { z } from "zod";
import { defineProblems } from "@/lib/problems";
import { keptError, problem } from "@/lib/server/problems.server";
import { OutsideFailure, shaped } from "@/lib/server/outside-services/outside-failure.server";
import { takeRefused } from "./refused-answers";

/** What the site throws for an answer of Luma's without a field it reads. */
function refusal(): unknown {
  try {
    return shaped("luma", z.object({ id: z.string() }), {});
  } catch (error) {
    return error;
  }
}

it("keeps an answer refused for its shape that the site reported, or kept in a column, and no other failure", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const problems = defineProblems("made-up", { down: "Luma is down" });
  const error = refusal();
  expect(takeRefused()).toEqual([]);
  problem(problems.down(), error);
  keptError(error);
  problem(problems.down(), new OutsideFailure("luma", "refused", { status: 503 }));
  problem(problems.down());
  const said = expect.stringMatching(/^Luma's JSON isn't the shape we read: id:/);
  expect(takeRefused()).toEqual([said, said]);
  expect(takeRefused()).toEqual([]);
});

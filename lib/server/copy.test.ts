import { expect, it } from "vitest";
import { serverProblems } from "./copy";

it("words the problems", () => {
  expect(serverProblems.badBody({ from: "Postmark" }).what).toContain("Postmark");
});

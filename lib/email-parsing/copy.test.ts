import { expect, it } from "vitest";
import { publicText } from "@/lib/problems";
import { mailParsingProblems } from "./copy";

it("words the problems", () => {
  expect(mailParsingProblems.charsetUnknown({ charset: publicText("x-mac") }).what).toContain("x-mac");
});

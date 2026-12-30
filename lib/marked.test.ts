import { expect, it } from "vitest";
import { markedPieces, partWords, unmarked } from "./marked";

const WORDS = "Open [your list](list), choose **Keys**, type `postmark`, and email {address}.";

it("splits words at their marks", () => {
  expect(markedPieces(WORDS)).toEqual([
    { as: "plain", words: "Open " },
    { as: "part", words: "your list", name: "list" },
    { as: "plain", words: ", choose " },
    { as: "bold", words: "Keys" },
    { as: "plain", words: ", type " },
    { as: "code", words: "postmark" },
    { as: "plain", words: ", and email " },
    { as: "part", words: "", name: "address" },
    { as: "plain", words: "." },
  ]);
});

it("reads as it's shown without its marks, a part whose words aren't the copy's filled in", () => {
  expect(unmarked(WORDS, { address: "jo@example.com" })).toBe(
    "Open your list, choose Keys, type postmark, and email jo@example.com.",
  );
  expect(unmarked("Nothing marked")).toBe("Nothing marked");
});

it("gives a part's words by its name", () => {
  expect(partWords(WORDS, "list")).toBe("your list");
});

import { describe, expect, it } from "vitest";
import { listing } from "./fixture-urls.mjs";

describe("listing", () => {
  const rows = {
    broadcast: [
      "/staff/supporters/broadcasts/9\tStall on Saturday (email, sent)",
      "/staff/supporters/broadcasts/10\tCoach times (text, draft)",
    ],
    politician: ["/staff/politicians/people/1\tTesty McTestface MP, Testshire"],
  };

  it("lists each kind of page with rows, the names lined up", () => {
    expect(listing(rows)).toEqual([
      "broadcasts",
      "  /staff/supporters/broadcasts/9   Stall on Saturday (email, sent)",
      "  /staff/supporters/broadcasts/10  Coach times (text, draft)",
      "\npoliticians",
      "  /staff/politicians/people/1  Testy McTestface MP, Testshire",
    ]);
  });

  it("keeps only the pages whose kind, path or name has the words, and says when none has", () => {
    expect(listing(rows, "coach")).toEqual([
      "broadcasts",
      "  /staff/supporters/broadcasts/10  Coach times (text, draft)",
    ]);
    expect(listing(rows, "POLITICIAN")).toHaveLength(2);
    expect(listing(rows, "march")).toEqual(['No fixture page matches "march".']);
  });
});

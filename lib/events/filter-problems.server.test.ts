import { expect, it } from "vitest";
import { addStaff, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { eventsFilterProblems } from "./filter-problems.server";

describeWithDatabase("eventsFilterProblems", () => {
  useTestDatabase();

  it("knows its owners, tags and marks, whichever way they're chosen, and names the rest", async () => {
    await addStaff("jo@pauseai.uk", ["outreach"]);
    await expect(
      eventsFilterProblems({
        params: {
          q: "anything",
          owner: ["jo@pauseai.uk", "!none", "gone@pauseai.uk"],
          tag: "!Gone",
          mark: ["removed", "!private", "guests-only", "hidden"],
        },
      }),
    ).resolves.toEqual(["owner=gone@pauseai.uk", "tag=!Gone", "mark=hidden"]);
  });

  it("knows the windows its date filter offers, and names any other", async () => {
    expect(await eventsFilterProblems({ params: { held: "30" } })).toEqual([]);
    expect(await eventsFilterProblems({ params: { held: "31" } })).toEqual(["held=31"]);
  });
});

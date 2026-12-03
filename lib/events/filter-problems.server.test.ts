import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { eventsFilterProblems } from "./filter-problems.server";

describeWithDatabase("eventsFilterProblems", () => {
  useTestDatabase();

  it("knows its owners, tags and places, whichever way they're chosen, and names the rest", async () => {
    await query("INSERT INTO staff_accounts (email, added_by) VALUES ('jo@pauseai.uk', 'admin@pauseai.uk')");
    await expect(
      eventsFilterProblems({
        params: {
          q: "anything",
          owner: ["jo@pauseai.uk", "!none", "gone@pauseai.uk"],
          place: ["online", "Atlantis"],
          tag: "!Gone",
          mark: ["removed", "!private", "hidden"],
        },
      }),
    ).resolves.toEqual(["owner=gone@pauseai.uk", "place=Atlantis", "tag=!Gone", "mark=hidden"]);
  });

  it("knows the windows its date filter offers, and names any other", async () => {
    expect(await eventsFilterProblems({ params: { held: "30" } })).toEqual([]);
    expect(await eventsFilterProblems({ params: { held: "31" } })).toEqual(["held=31"]);
  });
});

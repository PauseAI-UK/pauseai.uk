import { expect, it } from "vitest";
import { logChange } from "@/lib/server/audit.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { changesFilterProblems } from "./filter-problems.server";

describeWithDatabase("changesFilterProblems", () => {
  useTestDatabase();

  it("knows who's in the log, what they did and the dashboard's windows, and names the rest", async () => {
    await logChange("jo@pauseai.uk", "add note", { noteId: 1, politicianId: 1 });
    expect(
      await changesFilterProblems({
        params: { q: "x", actor: ["jo@pauseai.uk", "!gone@pauseai.uk"], action: "add note", when: "5" },
      }),
    ).toEqual(["actor=!gone@pauseai.uk", "when=5"]);
  });
});

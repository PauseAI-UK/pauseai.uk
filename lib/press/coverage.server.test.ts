import { expect, it } from "vitest";
import { addRows, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { shownCoverage } from "./coverage.server";

describeWithDatabase("shownCoverage", () => {
  useTestDatabase();

  it("lists the pieces shown, newest first and undated last, each with only the address and date it has", async () => {
    await addRows("press_outlets", { id: 1, name: "The Example Gazette" }, { id: 2, name: "Example TV" });
    const piece = { links: null, state: "shown", created_by: "test" };
    await addRows(
      "press_coverage",
      {
        ...piece,
        outlet_id: 1,
        title: "Older",
        url: "https://www.examplegazette.co.uk/older",
        published: "2026-09-01",
      },
      {
        ...piece,
        outlet_id: 2,
        title: "Undated, added first",
        medium: "Video",
        url: "https://www.example.tv/first",
        published: null,
      },
      {
        ...piece,
        outlet_id: 1,
        title: "Taken off",
        url: "https://www.examplegazette.co.uk/off",
        published: "2026-10-01",
        state: "removed",
      },
      {
        ...piece,
        outlet_id: 2,
        title: "Cross-posted",
        medium: "Video",
        url: null,
        links: [{ label: "YouTube", url: "https://www.youtube.com/watch?v=x" }],
        published: "2026-09-20",
      },
      {
        ...piece,
        outlet_id: 1,
        title: "Undated, added next",
        url: "https://www.examplegazette.co.uk/next",
        published: null,
      },
    );
    expect(await shownCoverage()).toStrictEqual([
      {
        id: 4,
        outlet: "Example TV",
        title: "Cross-posted",
        medium: "Video",
        links: [{ label: "YouTube", url: "https://www.youtube.com/watch?v=x" }],
        date: "2026-09-20",
      },
      {
        id: 1,
        outlet: "The Example Gazette",
        title: "Older",
        medium: "Article",
        url: "https://www.examplegazette.co.uk/older",
        date: "2026-09-01",
      },
      {
        id: 2,
        outlet: "Example TV",
        title: "Undated, added first",
        medium: "Video",
        url: "https://www.example.tv/first",
      },
      {
        id: 5,
        outlet: "The Example Gazette",
        title: "Undated, added next",
        medium: "Article",
        url: "https://www.examplegazette.co.uk/next",
      },
    ]);
  });
});

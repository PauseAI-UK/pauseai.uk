import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { supportersFilterProblems } from "./filter-problems.server";

describeWithDatabase("supportersFilterProblems", () => {
  useTestDatabase();

  it("checks a filter's events against those imported, and its MPs against those in office", async () => {
    await query(
      `INSERT INTO luma_events (id, name, url, start_at, access) VALUES ('evt-1', 'Meet-up', 'https://lu.ma/a', now(), 'manage')`,
    );
    const mp = await addTestPolitician({ name: "Mo Manchester", constituency: "Manchester Central" });
    expect(
      await supportersFilterProblems({
        params: {
          q: "jane",
          activity: ["member", "!letter"],
          contact: "email:events:yes",
          event: ["evt-1", "!evt-1"],
          campaign: "support-sobel-bill",
          wrote: "no",
          nation: "scotland",
          mp: [String(mp), `!${mp}`],
          near: "EH1",
          within: "10",
        },
      }),
    ).toEqual([]);
    expect(
      await supportersFilterProblems({
        params: {
          activity: "dancer",
          contact: "email:renamed-topic:yes",
          event: ["evt-gone", "!evt-1"],
          campaign: "old-campaign",
          wrote: "maybe",
          mp: String(mp + 1),
          within: "3",
        },
      }),
    ).toEqual([
      "activity=dancer",
      "contact=email:renamed-topic:yes",
      "event=evt-gone",
      "campaign=old-campaign",
      "wrote=maybe",
      `mp=${mp + 1}`,
      "within=3",
    ]);
  });

  it("knows the windows its date filters offer, and names any other", async () => {
    expect(await supportersFilterProblems({ params: { first: "7", registered: "30", unsubscribed: "90" } })).toEqual(
      [],
    );
    expect(await supportersFilterProblems({ params: { first: "8", registered: "", unsubscribed: "soon" } })).toEqual([
      "first=8",
      "unsubscribed=soon",
    ]);
  });
});

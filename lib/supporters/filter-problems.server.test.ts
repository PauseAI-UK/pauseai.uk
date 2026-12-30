import { expect, it } from "vitest";
import { sql } from "@/tests/build";
import { addRow, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { WITH_BROADCASTS } from "@/tests/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { supportersFilterProblems } from "./filter-problems.server";

describeWithDatabase("supportersFilterProblems", () => {
  useTestDatabase();

  it("checks a filter's events against those imported, and its MPs against those in office", async () => {
    await addRow("luma_events", { id: "evt-1", name: "Meet-up", url: "a", start_at: sql("now()") });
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

  it("checks a filter's regions against the organisation's country's", async () => {
    expect(await supportersFilterProblems({ params: { nation: ["scotland", "!wales"] } })).toEqual([]);
    expect(await supportersFilterProblems({ params: { nation: "CA" } })).toEqual(["nation=CA"]);
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      expect(await supportersFilterProblems({ params: { nation: ["CA", "!NY"] } })).toEqual([]);
      expect(await supportersFilterProblems({ params: { nation: "scotland" } })).toEqual(["nation=scotland"]);
    });
  });

  it("checks a filter's activities against those the organisation's supporters can have", async () => {
    expect(await supportersFilterProblems({ params: { activity: ["member", "paper", "march"] } })).toEqual([]);
    await inOrganisation(WITH_BROADCASTS, async () => {
      expect(await supportersFilterProblems({ params: { activity: ["march", "paper", "!lumaContact"] } })).toEqual([]);
      expect(await supportersFilterProblems({ params: { activity: ["member", "!letter", "whatsapp"] } })).toEqual([
        "activity=member",
        "activity=!letter",
        "activity=whatsapp",
      ]);
    });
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

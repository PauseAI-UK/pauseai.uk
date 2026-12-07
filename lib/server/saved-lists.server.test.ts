import { expect, it } from "vitest";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { createSavedFilter } from "@/lib/server/saved-filters.server";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { openSavedList } from "./saved-lists.server";
import { auditLogSavedList } from "@/app/(staff)/staff/_components/oversight/saved-list.server";
import { eventsSavedList } from "@/app/(staff)/staff/_components/events/saved-list.server";
import { politiciansSavedList } from "@/app/(staff)/staff/_components/politicians/saved-list.server";
import { supportersSavedList } from "@/app/(staff)/staff/_components/supporters/saved-list.server";
import { SAVED } from "@/app/(staff)/staff/saved-lists";
import { eventsCopy } from "@/lib/events/copy";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { politiciansCopy } from "@/app/(staff)/staff/_components/politicians/copy";
import { oversightCopy } from "@/lib/oversight/copy";

const JO = "jo@pauseai.uk";

describeWithDatabase("openSavedList", () => {
  useTestDatabase();

  it("loads the saved filter its link names, reads what it finds, and titles the page with what's on", async () => {
    // Its values are those still in the log.
    await addRow("audit_log", { actor: "sync", action: "sync politicians" });
    const id = await createSavedFilter(SAVED["audit-log"], "Sync's", { actor: "sync" }, JO);
    const log = await openSavedList(auditLogSavedList, { actor: "sync", saved: String(id) });
    expect(log.saved.loaded?.name).toBe("Sync's");
    expect([log.search.actor, log.search.filter.actor]).toEqual([["sync"], ["sync"]]);
    expect(await log.title((search) => [`Who: ${search.actor.join(", ")}`])).toBe(
      staffVocabulary.filters.pageTitle(oversightCopy.changes.title, "Who: sync"),
    );
  });

  it("titles each list's page, with words worked out later or none", async () => {
    const words = async (search: { q: string }) => [search.q];
    expect(await (await openSavedList(politiciansSavedList, { q: "jo" })).title(words)).toBe(
      staffVocabulary.filters.pageTitle(politiciansCopy.politicians.title, "jo"),
    );
    expect(await (await openSavedList(supportersSavedList, { q: "jo" })).title(words)).toBe(
      staffVocabulary.filters.pageTitle(supportersCopy.supporters.title, "jo"),
    );
    expect(await (await openSavedList(eventsSavedList, {})).title(() => [])).toBe(eventsCopy.events.title);
  });
});

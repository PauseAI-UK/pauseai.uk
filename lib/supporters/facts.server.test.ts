import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { addRow, addRows, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { refreshSupporterFacts } from "./facts.server";

describeWithDatabase("refreshSupporterFacts", () => {
  useTestDatabase();

  /** Each supporter's first seen, by their Luma user. */
  const firstSeen = () =>
    query(
      `SELECT k.luma_user_id AS user, s.first_seen_at AS at FROM supporters s
       JOIN supporter_links k ON k.supporter_id = s.id ORDER BY k.luma_user_id`,
    );

  it("sets each supporter's first seen to their earliest record, null with none that gives a time, for those asked for or everyone, writing only what changed", async () => {
    await addRow("luma_events", { id: "evt-1", name: "E", url: "e", start_at: "2026-06-01T00:00:00Z" });
    await addRows(
      "luma_people",
      { user_id: "usr-1", email: "a@example.com", name: "A", contact_since: "2026-03-01T00:00:00Z" },
      { user_id: "usr-2", email: "b@example.com", name: "B", contact_since: null },
      { user_id: "usr-3", email: "c@example.com", name: "C", contact_since: null },
    );
    await addRows(
      "luma_guests",
      { id: "g-1", event_id: "evt-1", user_id: "usr-1", registered_at: "2026-05-01T00:00:00Z" },
      { id: "g-2", event_id: "evt-1", user_id: "usr-2", registered_at: "2026-05-02T00:00:00Z" },
    );
    const ids: number[] = [];
    for (const [user, email] of [
      ["usr-1", "a@example.com"],
      ["usr-2", "b@example.com"],
      ["usr-3", "c@example.com"],
    ]) {
      const { id } = await addRow("supporters", {});
      await addRow("supporter_links", { supporter_id: id, luma_user_id: user, matched_value: email });
      ids.push(id);
    }
    // Only those asked for, when given some.
    expect(await refreshSupporterFacts(undefined, ids.slice(1))).toBe(1);
    expect(await firstSeen()).toEqual([
      { user: "usr-1", at: null },
      { user: "usr-2", at: new Date("2026-05-02T00:00:00Z") },
      { user: "usr-3", at: null },
    ]);
    // usr-3 has neither a contact date nor a registration, so already reads null.
    expect(await refreshSupporterFacts()).toBe(1);
    expect(await firstSeen()).toEqual([
      { user: "usr-1", at: new Date("2026-03-01T00:00:00Z") },
      { user: "usr-2", at: new Date("2026-05-02T00:00:00Z") },
      { user: "usr-3", at: null },
    ]);
    expect(await refreshSupporterFacts()).toBe(0);

    // A record goes: the supporter is first seen by the one left, or by none.
    await query("DELETE FROM luma_guests WHERE id = 'g-2'");
    await query("UPDATE luma_people SET contact_since = '2026-04-01T00:00:00Z' WHERE user_id = 'usr-3'");
    expect(await refreshSupporterFacts()).toBe(2);
    expect(await firstSeen()).toEqual([
      { user: "usr-1", at: new Date("2026-03-01T00:00:00Z") },
      { user: "usr-2", at: null },
      { user: "usr-3", at: new Date("2026-04-01T00:00:00Z") },
    ]);
  });
});

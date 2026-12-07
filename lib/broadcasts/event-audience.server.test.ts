import { expect, it } from "vitest";
import { describeWithDatabase, importFromLuma, useTestDatabase } from "@/tests/database";
import { lumaContact, lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import type { FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import { eventAudience } from "./event-audience.server";

/** Luma user `id`, registered for `event` with `status`. */
function guest(id: string, event: string, status: FlowLumaGuest["approval_status"]): FlowLumaGuest {
  return {
    ...lumaGuest(event, { name: id, email: `${id}@example.com`, user: id }, "2026-11-01T10:00:00Z"),
    approval_status: status,
  };
}

/** Events on Luma, each with its guests, imported; every guest following our calendar but those `unfollowed`. */
async function imported(events: Record<string, FlowLumaGuest[]>, unfollowed: string[] = []) {
  const guests = Object.values(events).flat();
  await importFromLuma({
    events: Object.entries(events).map(([id, guests]) => lumaEvent(id, id, "2026-12-01T18:00:00Z", null, { guests })),
    contacts: guests
      .filter((guest) => !unfollowed.includes(guest.user_id))
      .map((guest) =>
        lumaContact({ name: guest.user_name, email: guest.user_email, user: guest.user_id }, "2026-09-01T10:00:00Z"),
      ),
  });
}

describeWithDatabase("eventAudience", () => {
  useTestDatabase();

  it("finds everyone going to the event, whether or not they follow our calendar", async () => {
    await imported(
      {
        "evt-1": [
          guest("usr-going", "evt-1", "approved"),
          guest("usr-also-going", "evt-1", "approved"),
          guest("usr-waiting", "evt-1", "waitlist"),
          guest("usr-declined", "evt-1", "declined"),
          guest("usr-unfollowed", "evt-1", "approved"),
        ],
        "evt-2": [guest("usr-elsewhere", "evt-2", "approved")],
      },
      ["usr-unfollowed"],
    );

    const { search, total } = await eventAudience(["evt-1"]);
    expect(total).toBe(3);
    expect(search.event).toEqual(["evt-1"]);
    // Under no consent: an event message's filter has none.
    expect(search.contact).toEqual([]);
  });

  it("finds everyone going to any of several events, once each, and no one for none", async () => {
    await imported({
      "evt-1": [guest("usr-one", "evt-1", "approved")],
      "evt-2": [guest("usr-two", "evt-2", "approved"), guest("usr-one", "evt-2", "approved")],
      "evt-3": [guest("usr-elsewhere", "evt-3", "approved")],
    });

    const both = await eventAudience(["evt-1", "evt-2"]);
    expect(both.total).toBe(2);
    expect(both.search.event).toEqual(["evt-1", "evt-2"]);
    // As a filter, no events would find every supporter.
    expect(await eventAudience([])).toMatchObject({ total: 0 });
  });
});

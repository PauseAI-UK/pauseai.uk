import { expect, it } from "vitest";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { linkSupporters } from "@/lib/supporters/records.server";
import { eventAudience } from "./event-audience.server";

/** A Luma user registered for `event` with `status`, following our calendar unless `follows` is false. */
async function guest(id: string, event: string, status: string, follows = true) {
  await query("INSERT INTO luma_people (user_id, email, name, contact_since) VALUES ($1, $2, $1, $3)", [
    id,
    `${id}@example.com`,
    follows ? "2026-09-01T10:00:00Z" : null,
  ]);
  await query(
    `INSERT INTO luma_events (id, name, url, start_at, access) VALUES ($1, $1, $1, '2026-12-01T18:00:00Z', 'manage')
     ON CONFLICT DO NOTHING`,
    [event],
  );
  await query(
    `INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at)
     VALUES ($1, $2, $3, $4, '2026-11-01T10:00:00Z')`,
    [`gst-${id}`, event, id, status],
  );
}

describeWithDatabase("eventAudience", () => {
  useTestDatabase();

  it("finds everyone going to the event, whether or not they follow our calendar", async () => {
    await guest("usr-going", "evt-1", "approved");
    await guest("usr-also-going", "evt-1", "approved");
    await guest("usr-waiting", "evt-1", "waitlist");
    await guest("usr-declined", "evt-1", "declined");
    await guest("usr-unfollowed", "evt-1", "approved", false);
    await guest("usr-elsewhere", "evt-2", "approved");
    await linkSupporters();

    const { search, total } = await eventAudience(["evt-1"]);
    expect(total).toBe(3);
    expect(search.event).toEqual(["evt-1"]);
    // Under no consent: an event message's filter has none.
    expect(search.contact).toEqual([]);
  });

  it("finds everyone going to any of several events, once each, and no one for none", async () => {
    await guest("usr-one", "evt-1", "approved");
    await guest("usr-two", "evt-2", "approved");
    await query(
      `INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at)
       VALUES ('gst-both', 'evt-2', 'usr-one', 'approved', '2026-11-01T10:00:00Z')`,
    );
    await guest("usr-elsewhere", "evt-3", "approved");
    await linkSupporters();

    const both = await eventAudience(["evt-1", "evt-2"]);
    expect(both.total).toBe(2);
    expect(both.search.event).toEqual(["evt-1", "evt-2"]);
    // As a filter, no events would find every supporter.
    expect(await eventAudience([])).toMatchObject({ total: 0 });
  });
});

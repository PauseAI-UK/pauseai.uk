import { expect, it } from "vitest";
import { addFixtureData, addTestMps } from "@/scripts/fresh-database.mjs";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { NOTIFICATION_KINDS } from "@/lib/email/notification-kinds";
import { sweepNotifications } from "@/lib/email/notify.server";
import { OPEN_KINDS } from "./notification-sweep.server";

// The seed data (tests/fixtures/staff-data.sql) opens a notification of every
// kind, so the served site shows each kind's count in the sidebar and its
// strip on its page, a new kind's too. Each must be true of the seed data,
// or the first sweep on the served site ends it: so the sweep, run here on
// the seed data, ends none.

describeWithDatabase("the seed data's notifications", () => {
  const db = useTestDatabase();

  it("are one of every kind, each still true once every kind's sweep has run", { timeout: 60_000 }, async () => {
    addTestMps(db.url, "mp@example.org");
    addFixtureData(db.url);
    const open = async () =>
      (
        await query<{ kind: string; about: string }>(
          `SELECT kind, concat_ws(' ', blocked_address, mailing_id, luma_event_id, gmail_account, template_id, error_id,
               campaign_slug, conference_id, facts ->> 'job') AS about
             FROM notifications WHERE ended_at IS NULL ORDER BY kind, about`,
        )
      ).map(({ kind, about }) => `${kind}: ${about}`);
    const seeded = await open();
    expect([...new Set(seeded.map((line) => line.split(":")[0]))]).toEqual(Object.keys(NOTIFICATION_KINDS).sort());
    await sweepNotifications(Object.values(OPEN_KINDS), undefined);
    expect(await open()).toEqual(seeded);
  });
});

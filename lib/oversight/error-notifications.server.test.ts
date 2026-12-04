import { expect, it } from "vitest";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { notify, stripsOf, sweepNotifications } from "@/lib/email/notify.server";
import { errorSeenKind } from "./error-notifications.server";
import { oversightCopy } from "./copy";

const words = oversightCopy.errorsSeen.notification;

/** An error seen, to do, by its kind, route and words. Returns its ID. */
async function seen(kind: string, route: string, errorWords: string): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO errors_seen (key, kind, route, name, words, latest_words, count)
     VALUES ($1, $2, $3, 'Error', $4, $4, 3) RETURNING id::int AS id`,
    [`${kind} ${route} ${errorWords}`, kind, route, errorWords],
  );
  await notify(errorSeenKind, { error: id }, {}, undefined, { quiet: true });
  return id;
}

/** The errors whose notifications are open. */
const open = async () =>
  (
    await query<{ id: number }>(
      "SELECT error_id::int AS id FROM notifications WHERE kind = 'error-seen' AND ended_at IS NULL ORDER BY error_id",
    )
  ).map((row) => row.id);

describeWithDatabase("an error seen, as a notification", () => {
  useTestDatabase();

  it("says a server's error by its words and a browser's by its page alone, new or how often since", async () => {
    const server = await seen("route", "/api/thing", "It broke");
    const browser = await seen("browser-page", "/staff/<n>", "Secret words");
    await notify(errorSeenKind, { error: browser }, { happenings: 2 }, undefined);
    const strips = await stripsOf({ kinds: [errorSeenKind] }, "jo@pauseai.uk");
    expect(strips.map(({ title, detail, action, href }) => ({ title, detail, action, href }))).toEqual([
      {
        title: words.server.title("It broke"),
        detail: words.server.first,
        action: words.action,
        href: `/staff/errors/${server}`,
      },
      {
        title: words.browser.title("/staff/<n>"),
        detail: words.browser.again(2, 3),
        action: words.action,
        href: `/staff/errors/${browser}`,
      },
    ]);
    expect(JSON.stringify(strips)).not.toContain("Secret words");
  });

  it("ends, at the sweep, each whose error is marked done, and goes with its error", async () => {
    const done = await seen("route", "/api/a", "Done with");
    const going = await seen("route", "/api/b", "Still going");
    await query("UPDATE errors_seen SET done_at = now(), done_by = 'jo@pauseai.uk' WHERE id = $1", [done]);
    expect(await stripsOf({ kinds: [errorSeenKind] }, "jo@pauseai.uk")).toHaveLength(1);
    await sweepNotifications([errorSeenKind], undefined);
    expect(await open()).toEqual([going]);
    await query("DELETE FROM errors_seen WHERE id = $1", [going]);
    expect(await open()).toEqual([]);
  });
});

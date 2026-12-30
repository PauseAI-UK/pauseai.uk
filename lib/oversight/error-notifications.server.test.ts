import { staffHref } from "@/lib/staff-links";
import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { expect, it } from "vitest";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { notify, sweepNotifications } from "@/lib/email/notify.server";
import { stripsOf } from "@/lib/notifications/records.server";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { errorSeenKind } from "./error-notifications.server";
import { oversightCopy } from "./copy";

const words = oversightCopy.errorsSeen.notification;

/** An error seen, to do, by its kind, route and words. Returns its ID. */
async function seen(kind: string, route: string, errorWords: string): Promise<number> {
  const { id } = await addRow("errors_seen", {
    key: `${kind} ${route} ${errorWords}`,
    kind,
    route,
    words: errorWords,
    latest_words: errorWords,
    count: 3,
  });
  await notify(errorSeenKind, { error: id }, {}, { quiet: true });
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
    await notify(errorSeenKind, { error: browser }, { happenings: 2 });
    const strips = await stripsOf({ kinds: [errorSeenKind] }, "jo@pauseai.uk");
    expect(strips.map(({ title, detail, action, href }) => ({ title, detail, action, href }))).toEqual([
      {
        title: "Error on pauseai.uk server: It broke",
        detail: "Something new went wrong on pauseai.uk. You'll be emailed about it again at most once a day.",
        action: words.action,
        href: staffHref.error(server),
      },
      {
        title: "Browser error on pauseai.uk: /staff/<n>",
        detail: words.browser.again(2, 3),
        action: words.action,
        href: staffHref.error(browser),
      },
    ]);
    expect(JSON.stringify(strips)).not.toContain("Secret words");
  });

  it("names the address of the organisation whose staff it tells, each time it's told of the error", async () => {
    const titles = async () => {
      const id = await seen("route", "/api/thing", "It broke");
      await notify(errorSeenKind, { error: id }, { happenings: 1 });
      await seen("browser-page", "/march", "Words");
      const strips = await stripsOf({ kinds: [errorSeenKind] }, "jo@pauseai.uk");
      return strips.map(({ title, detail }) => ({ title, detail }));
    };
    expect(await inOrganisation(ALLIANCE_ORGANISATION, titles)).toEqual([
      {
        title: `Error on ${ALLIANCE_HOST} server: It broke`,
        detail: words.server.again(ALLIANCE_HOST, 1, 3),
      },
      { title: `Browser error on ${ALLIANCE_HOST}: /march`, detail: words.browser.first },
    ]);
    expect(words.server.again("pauseai.uk", 2, 3)).toBe(
      "This is still going wrong on pauseai.uk. 2 more times since the last email about it, 3 in all.",
    );
  });

  it("ends, at the sweep, each whose error is marked done, and goes with its error", async () => {
    const done = await seen("route", "/api/a", "Done with");
    const going = await seen("route", "/api/b", "Still going");
    await query("UPDATE errors_seen SET done_at = now(), done_by = 'jo@pauseai.uk' WHERE id = $1", [done]);
    expect(await stripsOf({ kinds: [errorSeenKind] }, "jo@pauseai.uk")).toHaveLength(1);
    await sweepNotifications([errorSeenKind]);
    expect(await open()).toEqual([going]);
    await query("DELETE FROM errors_seen WHERE id = $1", [going]);
    expect(await open()).toEqual([]);
  });
});

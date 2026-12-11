import { afterEach, expect, it, vi } from "vitest";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { notifications } from "@/tests/notifications";
import { stripsOf, sweepNotifications } from "@/lib/email/notify.server";
import { query } from "@/lib/server/db.server";
import { eventUntagged, notifyUntagged } from "./tag-notifications.server";
import { lumaManagePage, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";

const LUMA_CALENDAR_MANAGE_URL = lumaManagePage(PAUSEAI_UK_ORGANISATION);
import { eventsCopy } from "./copy";
import { eventEmailsCopy } from "./sent-copy";

afterEach(() => vi.unstubAllEnvs());

/** An event of ours on Luma, to come, untagged, in `city` or online: its url, as the import keeps it, is its page's id. */
const addEvent = (id: string, name: string, city: string | null) =>
  addRow("luma_events", {
    id,
    name,
    url: id,
    start_at: "2030-01-01T18:00:00Z",
    location: city && { city },
    location_type: city ? "offline" : "online",
  });

const open = async () =>
  (await query<{ id: string }>("SELECT luma_event_id AS id FROM notifications WHERE ended_at IS NULL ORDER BY id")).map(
    (row) => row.id,
  );

describeWithDatabase("events to tag", () => {
  useTestDatabase();

  it("opens one for each event to tag, emailed once with where it is, shown as a strip to the calendar, until it's tagged or passes", async () => {
    const sent = await notifications();
    await addEvent("kent", "Kent flyering", "Tunbridge Wells");
    await addEvent("mystery", "A mystery", null);
    await notifyUntagged([{ id: "kent" }, { id: "mystery" }]);
    await notifyUntagged([{ id: "kent" }]);
    const copy = eventEmailsCopy.untagged;
    expect(sent.map((email) => email.Subject)).toEqual([copy.title("Kent flyering"), copy.title("A mystery")]);
    expect(sent[0].TextBody).toContain("Tunbridge Wells");
    expect(sent[0].TextBody).toContain("https://luma.com/kent");
    expect(sent[0].TextBody).toContain(LUMA_CALENDAR_MANAGE_URL);
    expect(sent[1].TextBody).toContain(eventsCopy.events.online);
    expect(await stripsOf({ kinds: [eventUntagged] }, "jo@pauseai.uk")).toEqual([
      expect.objectContaining({
        detail: copy.detail,
        action: copy.action,
        href: LUMA_CALENDAR_MANAGE_URL,
        tone: "blue",
      }),
      expect.objectContaining({ title: copy.title("A mystery") }),
    ]);
    // Kent is tagged by hand, and the mystery is gone from the calendar.
    await query("UPDATE luma_events SET tags = '{tag-kent}' WHERE id = 'kent'");
    expect((await stripsOf({ kinds: [eventUntagged] }, "jo@pauseai.uk")).map((strip) => strip.title)).toEqual([
      copy.title("A mystery"),
    ]);
    await sweepNotifications([eventUntagged], undefined);
    expect(await open()).toEqual(["mystery"]);
    await query("UPDATE luma_events SET removed_at = now() WHERE id = 'mystery'");
    expect(await stripsOf({ kinds: [eventUntagged] }, "jo@pauseai.uk")).toEqual([]);
    await sweepNotifications([eventUntagged], undefined);
    expect(await open()).toEqual([]);
  });
});

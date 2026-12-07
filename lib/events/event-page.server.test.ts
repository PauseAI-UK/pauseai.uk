import { expect, it } from "vitest";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { query } from "@/lib/server/db.server";
import { eventPage } from "./event-page.server";

/** One of our events, or with `view`, one another calendar runs. */
async function addEvent(id: string, access = "manage") {
  await addRow("luma_events", {
    id,
    name: `Event ${id}`,
    url: id,
    start_at: "2026-12-01T18:00:00Z",
    access,
    location: { city: "London" },
  });
}

/** A guest of `eventId`, with their name on Luma, and what's on their registration. */
async function addGuest(
  id: string,
  eventId: string,
  name: string,
  more: {
    status?: string;
    removed?: boolean;
    postcode?: string;
    addressFirstLine?: string;
    phone?: string;
    cameFrom?: string;
  } = {},
) {
  await addRow("luma_people", { user_id: `usr-${id}`, email: `${id}@example.com`, name });
  await addRow("luma_guests", {
    id,
    event_id: eventId,
    user_id: `usr-${id}`,
    approval_status: more.status ?? "approved",
    registered_at: "2026-11-01T10:00:00Z",
    changed_at: "2026-11-03T10:00:00Z",
    postcode: more.postcode ?? null,
    phone: more.phone ?? null,
    utm_source: more.cameFrom ?? null,
    removed_at: more.removed ? sql("now()") : null,
    address_first_line: more.addressFirstLine ?? null,
  });
}

describeWithDatabase("eventPage", () => {
  useTestDatabase();

  it("has the event and its guests Luma lists, by status then name, those with none last, each with their supporter", async () => {
    await addEvent("evt-1");
    await addGuest("gst-zoe", "evt-1", "Zoe");
    await addGuest("gst-ann", "evt-1", "ann", {
      postcode: "M1 1AE",
      addressFirstLine: "1 Example Street",
      phone: "+447700900001",
      cameFrom: "brixton",
    });
    await addGuest("gst-none", "evt-1", "");
    await addGuest("gst-wait", "evt-1", "Bea", { status: "waitlist" });
    await addGuest("gst-declined", "evt-1", "Al", { status: "declined" });
    await addGuest("gst-pending", "evt-1", "Cy", { status: "pending_approval" });
    await addGuest("gst-removed", "evt-1", "Gone", { removed: true });
    await addEvent("evt-other");
    await addGuest("gst-other", "evt-other", "Other");
    const supporter = await addRow("supporters", {});
    await addRow("supporter_links", {
      supporter_id: supporter.id,
      luma_user_id: "usr-gst-ann",
      matched_value: "gst-ann@example.com",
    });

    const found = await eventPage("evt-1", true);
    expect(found!.event).toMatchObject({ id: "evt-1", name: "Event evt-1", going: 3, url: "https://luma.com/evt-1" });
    expect(found!.event).not.toHaveProperty("hostEmails");
    expect(found!.guests!.map((guest) => guest.id)).toEqual([
      "gst-ann",
      "gst-zoe",
      "gst-none",
      "gst-pending",
      "gst-wait",
      "gst-declined",
    ]);
    expect(found!.guests![0]).toEqual({
      id: "gst-ann",
      name: "ann",
      email: "gst-ann@example.com",
      supporterId: supporter.id,
      status: "approved",
      registeredAt: new Date("2026-11-01T10:00:00Z"),
      changedAt: new Date("2026-11-03T10:00:00Z"),
      postcode: "M1 1AE",
      addressFirstLine: "1 Example Street",
      phone: "+447700900001",
      cameFrom: "brixton",
    });
    expect(found!.guests![1]).toMatchObject({
      supporterId: null,
      postcode: null,
      addressFirstLine: null,
      phone: null,
      cameFrom: null,
    });
    expect(found!.counts).toEqual([
      { status: "approved", n: 3 },
      { status: "pending_approval", n: 1 },
      { status: "waitlist", n: 1 },
      { status: "declined", n: 1 },
    ]);
  });

  it("has no guests for staff who don't see supporters", async () => {
    await addEvent("evt-1");
    await addGuest("gst-ann", "evt-1", "Ann");
    expect(await eventPage("evt-1", false)).toMatchObject({
      event: { id: "evt-1", hosts: [] },
      questions: [],
      guests: null,
      counts: null,
    });
  });

  it("has the questions the event asks, in Luma's order, each with what the site keeps of its answers, for all staff", async () => {
    await addEvent("evt-1");
    // Never read by the import: none, as for one that asks nothing.
    expect((await eventPage("evt-1", true))!.questions).toEqual([]);
    await addEvent("evt-2");
    await query("UPDATE luma_events SET questions = $1 WHERE id = 'evt-2'", [
      ["Postcode (to find your MP)", "Address line 1", "First line of your address"],
    ]);
    const questions = [
      { label: "Postcode (to find your MP)", kept: "postcode" },
      // Worded as the import doesn't know it: its answers stay on Luma.
      { label: "Address line 1", kept: null },
      { label: "First line of your address", kept: "addressFirstLine" },
    ];
    expect((await eventPage("evt-2", true))!.questions).toEqual(questions);
    expect((await eventPage("evt-2", false))!.questions).toEqual(questions);
  });

  it("finds no event that isn't ours, or that we don't know", async () => {
    await addEvent("evt-theirs", "view");
    expect(await eventPage("evt-theirs", true)).toBeUndefined();
    expect(await eventPage("evt-unknown", true)).toBeUndefined();
  });
});

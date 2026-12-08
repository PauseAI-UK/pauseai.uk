import { expect, it } from "vitest";
import type { FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import { addRow, describeWithDatabase, importFromLuma, useTestDatabase } from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { query } from "@/lib/server/db.server";
import { eventPage } from "./event-page.server";

/** When each guest registered. */
const REGISTERED = "2026-11-01T10:00:00Z";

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

/** A guest of `eventId` on Luma, with their name there, and what's on their registration. */
function guest(
  id: string,
  eventId: string,
  name: string,
  more: {
    status?: FlowLumaGuest["approval_status"];
    postcode?: string;
    addressFirstLine?: string;
    phone?: string;
    cameFrom?: string;
  } = {},
): FlowLumaGuest {
  const answers = [
    ...(more.postcode ? [{ label: "What's your postcode?", answer: more.postcode }] : []),
    ...(more.addressFirstLine ? [{ label: "First line of your address", answer: more.addressFirstLine }] : []),
  ];
  return {
    ...lumaGuest(eventId, { name, email: `${id}@example.com`, user: `usr-${id}` }, REGISTERED),
    id,
    approval_status: more.status ?? "approved",
    phone_number: more.phone,
    utm_source: more.cameFrom,
    registration_answers: answers,
  };
}

/** One of our events on Luma, in London, with `guests`. */
const ours = (id: string, guests: FlowLumaGuest[] = []) =>
  lumaEvent(id, `Event ${id}`, "2026-12-01T18:00:00Z", { city: "London" }, { url: `https://luma.com/${id}`, guests });

describeWithDatabase("eventPage", () => {
  useTestDatabase();

  it("has the event and its guests Luma lists, by status then name, those with none last, each with their supporter", async () => {
    const guests = [
      guest("gst-zoe", "evt-1", "Zoe"),
      guest("gst-ann", "evt-1", "ann", {
        postcode: "M1 1AE",
        addressFirstLine: "1 Example Street",
        phone: "+447700900001",
        cameFrom: "brixton",
      }),
      guest("gst-none", "evt-1", ""),
      guest("gst-wait", "evt-1", "Bea", { status: "waitlist" }),
      guest("gst-declined", "evt-1", "Al", { status: "declined" }),
      guest("gst-pending", "evt-1", "Cy", { status: "pending_approval" }),
    ];
    const other = ours("evt-other", [guest("gst-other", "evt-other", "Other")]);
    await importFromLuma({ events: [ours("evt-1", [...guests, guest("gst-removed", "evt-1", "Gone")]), other] });
    // The next run finds one gone from Luma.
    await importFromLuma({ events: [ours("evt-1", guests)] });
    const [{ supporter }] = await query<{ supporter: number }>(
      "SELECT supporter_id::int AS supporter FROM supporter_links WHERE luma_user_id = 'usr-gst-ann'",
    );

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
      supporterId: supporter,
      status: "approved",
      registeredAt: new Date(REGISTERED),
      changedAt: expect.any(Date),
      postcode: "M1 1AE",
      addressFirstLine: "1 Example Street",
      phone: "+447700900001",
      cameFrom: "brixton",
    });
    // Every guest is linked to a supporter.
    expect(found!.guests![1]).toMatchObject({
      supporterId: expect.any(Number),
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
    await importFromLuma({ events: [ours("evt-1", [guest("gst-ann", "evt-1", "Ann")])] });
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

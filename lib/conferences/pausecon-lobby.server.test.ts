import { expect, it } from "vitest";
import { addRows, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { createConference } from "./records.server";
import { lobbyingByConstituency } from "./pausecon-uk-2027.server";

const STARTS = {
  saturday: "2027-02-27T10:00:00Z",
  sunday: "2027-02-28T10:00:00Z",
  panel: "2027-02-28T18:30:00Z",
  monday: "2027-03-01T09:30:00Z",
  lobby: "2027-03-02T11:00:00Z",
};

describeWithDatabase("who's coming to PauseCon's lobby", () => {
  useTestDatabase();

  it("is no one before the conference is set up", async () => {
    expect(await lobbyingByConstituency()).toEqual({ byConstituency: new Map(), total: 0 });
  });

  it("counts the lobby's guests who weren't turned away or removed, by their postcode's constituency, and in all", async () => {
    await addRows(
      "luma_events",
      ...Object.entries(STARTS).map(([day, start]) => ({ id: `evt-${day}`, name: day, url: day, start_at: start })),
    );
    await createConference(
      "pausecon-uk-2027",
      { name: "PauseCon UK 2027", nights: [], events: Object.keys(STARTS).map((day) => `evt-${day}`) },
      "jo@pauseai.uk",
    );
    await addRows(
      "postcode_places",
      { postcode: "IP11AA", constituency: "Ipswich", constituency_checked: true },
      { postcode: "LS61AA", constituency: null, constituency_checked: true },
    );
    const guest = (id: string, event: string, postcode: string | null, more: Record<string, unknown> = {}) => ({
      id,
      user_id: `usr-${id}`,
      event_id: event,
      postcode,
      ...more,
    });
    await addRows(
      "luma_people",
      ..."abcdefg".split("").map((id) => ({ user_id: `usr-${id}`, email: `${id}@example.com` })),
    );
    await addRows(
      "luma_guests",
      guest("a", "evt-lobby", "IP1 1AA"),
      guest("b", "evt-lobby", "ip11aa", { approval_status: "pending_approval" }),
      // Coming, but their constituency isn't known: counted in all alone.
      guest("c", "evt-lobby", "LS6 1AA"),
      guest("d", "evt-lobby", null),
      // Not coming, or not to the lobby.
      guest("e", "evt-lobby", "IP1 1AA", { approval_status: "declined" }),
      guest("f", "evt-lobby", "IP1 1AA", { removed_at: "2026-12-02T10:00:00Z" }),
      guest("g", "evt-monday", "IP1 1AA"),
    );
    expect(await lobbyingByConstituency()).toEqual({ byConstituency: new Map([["Ipswich", 2]]), total: 4 });
  });
});

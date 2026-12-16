import { expect, it } from "vitest";
import type { FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import { describeWithDatabase, importFromLuma, useTestDatabase } from "@/tests/database";
import { createConference } from "./records.server";
import { lobbyingByConstituency } from "./pausecon-uk-2027.server";

const STARTS = {
  saturday: "2027-02-27T10:00:00Z",
  sunday: "2027-02-28T10:00:00Z",
  panel: "2027-02-28T18:30:00Z",
  monday: "2027-03-01T09:30:00Z",
  lobby: "2027-03-02T11:00:00Z",
};

/**
 * A guest of an event on Luma, with `postcode` as their answer, if any: the
 * import looks it up with the fake postcodes.io, which puts M1 1AE in
 * Manchester Central and knows no constituency for BS1 1AA.
 */
function guest(id: string, postcode: string | null, status: FlowLumaGuest["approval_status"] = "approved") {
  return {
    id: `gst-${id}`,
    user_id: `usr-${id}`,
    user_email: `${id}@example.com`,
    user_name: id,
    approval_status: status,
    registered_at: "2026-12-01T10:00:00Z",
    ...(postcode && { registration_answers: [{ label: "Postcode", answer: postcode }] }),
  };
}

describeWithDatabase("who's coming to PauseCon's lobby", () => {
  useTestDatabase();

  it("is no one before the conference is set up", async () => {
    expect(await lobbyingByConstituency()).toEqual({ byConstituency: new Map(), total: 0 });
  });

  it("counts the lobby's guests who weren't turned away, by their postcode's constituency, and in all", async () => {
    const guests: Record<string, ReturnType<typeof guest>[]> = {
      lobby: [
        guest("a", "M1 1AE"),
        guest("b", "M1 1AE", "pending_approval"),
        // Coming, but their constituency isn't known: counted in all alone.
        guest("c", "BS1 1AA"),
        guest("d", null),
        // Turned away.
        guest("e", "M1 1AE", "declined"),
      ],
      // Not coming to the lobby.
      monday: [guest("f", "M1 1AE")],
    };
    await importFromLuma({
      events: Object.entries(STARTS).map(([day, start]) => ({
        id: `evt-${day}`,
        name: day,
        url: day,
        start_at: start,
        created_at: "2026-11-01T10:00:00Z",
        visibility: "public" as const,
        require_approval: false,
        location_type: "offline" as const,
        geo_address_json: null,
        tags: [],
        guests: guests[day] ?? [],
      })),
    });
    await createConference(
      "pausecon-uk-2027",
      { name: "PauseCon UK 2027", nights: [], events: Object.keys(STARTS).map((day) => `evt-${day}`) },
      "jo@pauseai.uk",
    );
    expect(await lobbyingByConstituency()).toEqual({ byConstituency: new Map([["Manchester Central", 2]]), total: 4 });
  });
});

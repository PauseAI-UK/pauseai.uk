import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { flowLuma, type FlowLuma, type FlowLumaEvent, type FlowLumaGuest } from "./flow-luma";
import { fixtureResponse } from "./outside-services";

const guest = (id: string, status: FlowLumaGuest["approval_status"] = "approved"): FlowLumaGuest => ({
  id,
  user_id: `usr-${id}`,
  user_email: `${id}@example.com`,
  user_name: `Guest ${id}`,
  approval_status: status,
  registered_at: "2026-10-01T10:00:00Z",
});

/** Writes a flow's part of the calendar, as the storyboard's steps do. */
const giveLuma = (scope: string, luma: FlowLuma, dir: string) =>
  writeFileSync(join(dir, `${scope}.json`), JSON.stringify(luma));

const conference: FlowLumaEvent = {
  id: "evt-flow-conference",
  name: "A flow's conference",
  url: "https://luma.com/flow-conference",
  start_at: "2027-02-27T10:00:00Z",
  created_at: "2026-09-01T10:00:00Z",
  visibility: "private",
  require_approval: true,
  location_type: "offline",
  geo_address_json: { city: "London" },
  tags: [],
  guests: [guest("going"), guest("waiting", "pending_approval")],
};

describe("a flow's part of the Luma calendar", () => {
  const dir = mkdtempSync(join(tmpdir(), "flow-luma-"));
  afterEach(() => vi.unstubAllEnvs());
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("is what the flow gave, for it alone, and nothing for a flow that gave none", () => {
    giveLuma("flow_a", { events: [conference] }, dir);
    expect(flowLuma("flow_a", dir)).toEqual({ events: [conference], guests: {} });
    expect(flowLuma("flow_b", dir)).toEqual({ events: [], guests: {} });
    expect(flowLuma(undefined, dir)).toEqual({ events: [], guests: {} });
    expect(flowLuma("flow_a", undefined)).toEqual({ events: [], guests: {} });
  });

  it("is on the fake calendar the flow's import reads, beside the fixture's, from LUMA_DIR", async () => {
    vi.stubEnv("LUMA_DIR", dir);
    giveLuma("flow_c", { events: [conference], guests: { "evt-fixture-london-protest": [guest("late")] } }, dir);
    const luma = "https://public-api.luma.com/v1";
    const list = await fixtureResponse(`${luma}/calendars/events/list?x=1`, undefined, "flow_c")!.json();
    expect(list.entries.at(-1)).toMatchObject({ id: conference.id, access: "manage", visibility: "private" });
    expect(list.entries.length).toBeGreaterThan(8);
    const own = `${luma}/events/guests/list?event_id=${conference.id}`;
    const waiting = await fixtureResponse(`${own}&approval_status=pending_approval`, undefined, "flow_c")!.json();
    expect(waiting.entries.map((g: FlowLumaGuest) => g.id)).toEqual(["waiting"]);
    // The fixture's event has the fixture's guests, and the flow's too, on the page after the first.
    const protest = `${luma}/events/guests/list?event_id=evt-fixture-london-protest&pagination_cursor=page-2`;
    const rest = await fixtureResponse(protest, undefined, "flow_c")!.json();
    expect(rest.entries.at(-1).id).toBe("late");
    const details = await fixtureResponse(`${luma}/events/get?event_id=${conference.id}`, undefined, "flow_c")!.json();
    expect(details).toEqual({ id: conference.id, access: "manage", hosts: [], registration_questions: [] });
    // Another flow's calendar is the fixture's alone.
    const other = await fixtureResponse(`${luma}/calendars/events/list?x=1`, undefined, "flow_d")!.json();
    expect(other.entries.map((e: { id: string }) => e.id)).not.toContain(conference.id);
  });
});

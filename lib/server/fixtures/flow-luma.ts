// A storyboard flow's own part of the fake Luma calendar: events of its own
// beside the fixture's, with their guests, and more guests for the
// fixture's events. The flow writes them to LUMA_DIR/<scope>.json, its
// database's name (giveLuma in tests/storyboard/supporter-steps.ts), and the fake Luma (fakes/luma.ts) lists them
// to the import, so they reach the flow's database as production's do:
// through the import, which links each guest to a supporter. Flows run at
// once against one server, so each sees only its own. What the fake is asked
// to add as a guest isn't kept: a flow lists every guest its events have.
/** A guest of an event, as Luma's API lists one: who registered, under which address, and when. */
export type FlowLumaGuest = {
  id: string;
  user_id: string;
  user_email: string;
  user_name: string;
  approval_status: "approved" | "pending_approval" | "waitlist" | "declined";
  registered_at: string;
};

/** An event on the calendar, as Luma's API lists one, and its guests. */
export type FlowLumaEvent = {
  id: string;
  name: string;
  url: string;
  start_at: string;
  created_at: string;
  visibility: "public" | "private" | "members-only";
  require_approval: boolean;
  location_type: "offline" | "online";
  geo_address_json: { address?: string; city?: string; region?: string; country?: string } | null;
  tags: { id: string; name: string }[];
  guests: FlowLumaGuest[];
};

/** A flow's part of the calendar: its own events, and guests of the fixture's events beyond the fixture's own, by event. */
export type FlowLuma = { events?: FlowLumaEvent[]; guests?: Record<string, FlowLumaGuest[]> };

/**
 * The flow on `scope`'s part of the calendar, in `dir`/<scope>.json, nothing
 * if it gave none. Node's fs is loaded only when there's a file to read, not
 * imported: the gallery's browser tests bundle the fake Luma (through
 * components/events/GroupEvents.tsx), where there's no fs, and no flow.
 */
export function flowLuma(scope: string | undefined, dir = process.env.LUMA_DIR): Required<FlowLuma> {
  if (!scope || !dir) return { events: [], guests: {} };
  const { existsSync, readFileSync } = process.getBuiltinModule("node:fs");
  // A path known only when it runs, in a folder of fixture builds alone (letters-inbox.ts says why it's ignored).
  const file = `${dir}/${scope}.json`;
  const given = existsSync(/*turbopackIgnore: true*/ file)
    ? readFileSync(/*turbopackIgnore: true*/ file, "utf8")
    : "{}";
  const { events = [], guests = {} } = JSON.parse(given) as FlowLuma;
  return { events, guests };
}

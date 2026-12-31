import { ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import {
  addGuests,
  addToLuma,
  flowLuma,
  giveLuma,
  type FlowLumaContact,
  type FlowLumaEvent,
  type FlowLumaGuest,
} from "./flow-luma";
import { MARCHES } from "@/lib/marches";
import { fixtureResponse } from "./outside-services";

const guest = (id: string, status: FlowLumaGuest["approval_status"] = "approved"): FlowLumaGuest => ({
  id,
  user_id: `usr-${id}`,
  user_email: `${id}@example.com`,
  user_name: `Guest ${id}`,
  approval_status: status,
  registered_at: "2026-10-01T10:00:00Z",
});

const contact = (id: string, since = "2026-09-01T00:00:00Z"): FlowLumaContact => ({
  id: `usr-${id}`,
  user_id: `usr-${id}`,
  email: `${id}@example.com`,
  name: `Contact ${id}`,
  created_at: since,
});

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

const luma = "https://public-api.luma.com/v1";
const ask = async (path: string, scope?: string, init?: RequestInit) =>
  fixtureResponse(`${luma}${path}`, init, scope)!.json();

describe("a test's part of the Luma calendar", () => {
  const dir = mkdtempSync(join(tmpdir(), "flow-luma-"));
  afterEach(() => vi.unstubAllEnvs());
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("is what a flow gave, in its file, for it alone, and nothing for a flow that gave none", () => {
    giveLuma({ events: [conference] }, { scope: "flow_a", dir });
    expect(flowLuma("flow_a", dir)).toEqual({
      events: [conference],
      guests: {},
      contacts: [],
      pages: {},
      webhooks: {},
      alone: false,
    });
    expect(flowLuma("flow_b", dir)).toEqual({
      events: [],
      guests: {},
      contacts: [],
      pages: {},
      webhooks: {},
      alone: false,
    });
  });

  it("is in memory with no folder, and adds to what's there: an event or contact in place of its own, guests after", () => {
    giveLuma({
      events: [conference],
      guests: { "evt-other": [guest("one")] },
      contacts: [contact("kim"), contact("lee")],
    });
    addToLuma({
      events: [{ ...conference, name: "Renamed" }],
      guests: { "evt-other": [guest("two")] },
      contacts: [contact("kim", "2026-10-01T00:00:00Z")],
      alone: true,
    });
    expect(flowLuma()).toMatchObject({
      events: [{ name: "Renamed" }],
      guests: { "evt-other": [{ id: "one" }, { id: "two" }] },
      contacts: [{ user_id: "usr-lee" }, { user_id: "usr-kim", created_at: "2026-10-01T00:00:00Z" }],
      alone: true,
    });
    addToLuma({});
    expect(flowLuma().alone).toBe(true);
  });

  it("gives a march's event's page the name and times the march is written to have, any other event's an evening, and over either what the test says its page says", async () => {
    const page = async (event: string, scope?: string) =>
      (await fixtureResponse(`https://api.lu.ma/event/get?event_api_id=${event}`, undefined, scope)!.json()).event;
    giveLuma({});
    const london = MARCHES["uk-2027-04"];
    const written = {
      name: "March to Freeze AI 2027",
      start_at: london.startAt,
      end_at: london.endAt,
      timezone: london.timeZone,
    };
    expect(await page(london.lumaEventId)).toEqual(written);
    const evening = {
      name: "",
      start_at: "2026-11-20T18:00:00.000Z",
      end_at: "2026-11-20T21:00:00.000Z",
      timezone: "Europe/London",
    };
    expect(await page("evt-any-other")).toEqual(evening);
    // Its date moved on Luma, then it's renamed: the newer in place of the older, what neither says kept, and another event's kept.
    const moved = { name: "", start_at: "2027-03-13T12:00:00Z", end_at: "2027-03-13T15:00:00Z" };
    addToLuma({ pages: { [london.lumaEventId]: moved, "evt-any-other": moved } });
    expect(await page(london.lumaEventId)).toEqual({ ...written, ...moved });
    const renamed = { ...moved, name: "March to Freeze AI 2027" };
    addToLuma({ pages: { [london.lumaEventId]: renamed } });
    expect(await page(london.lumaEventId)).toEqual({ ...written, ...renamed });
    expect(await page("evt-any-other")).toEqual({ ...evening, ...moved });
    giveLuma({});
  });

  it("keeps each guest added once, on the test's own event or beside the fixture's guests", () => {
    giveLuma({ events: [conference] });
    addGuests(
      undefined,
      conference.id,
      [{ email: "New@Example.com", name: "New" }, { email: "going@example.com" }],
      "pending_approval",
      "2026-10-16T12:00:00Z",
    );
    addGuests(undefined, "evt-fixture", [{ email: "late@example.com" }], "approved", "2026-10-16T12:00:00Z");
    const { events, guests } = flowLuma();
    expect(events[0].guests.map((g) => [g.user_email, g.user_name, g.approval_status])).toEqual([
      ["going@example.com", "Guest going", "approved"],
      ["waiting@example.com", "Guest waiting", "pending_approval"],
      ["new@example.com", "New", "pending_approval"],
    ]);
    expect(guests["evt-fixture"].map((g) => [g.user_email, g.user_name])).toEqual([["late@example.com", ""]]);
  });

  it("is on the fake calendar the import reads, beside the fixture's or alone, from LUMA_DIR", async () => {
    vi.stubEnv("LUMA_DIR", dir);
    giveLuma(
      { events: [conference], guests: { "evt-fixture-london-protest": [guest("late")] } },
      { scope: "flow_c", dir },
    );
    const list = await ask("/calendars/events/list?x=1", "flow_c");
    expect(list.entries.at(-1)).toMatchObject({ id: conference.id, access: "manage", visibility: "private" });
    expect(list.entries.length).toBeGreaterThan(8);
    const waiting = await ask(
      `/events/guests/list?event_id=${conference.id}&approval_status=pending_approval`,
      "flow_c",
    );
    expect(waiting.entries.map((g: FlowLumaGuest) => g.id)).toEqual(["waiting"]);
    // The fixture's event has the fixture's guests, and the flow's too, on the page after the first.
    const rest = await ask(
      "/events/guests/list?event_id=evt-fixture-london-protest&pagination_cursor=page-2",
      "flow_c",
    );
    expect(rest.entries.at(-1).id).toBe("late");
    expect(await ask(`/events/get?event_id=${conference.id}`, "flow_c")).toEqual({
      id: conference.id,
      access: "manage",
      require_approval: true,
      hosts: [],
      registration_questions: [],
    });
    expect((await ask("/calendars/contacts/list?x=1", "flow_c")).entries.length).toBeGreaterThan(0);
    // Another flow's calendar is the fixture's alone; one given alone is its own alone, with no contacts.
    expect((await ask("/calendars/events/list?x=1", "flow_d")).entries.map((e: { id: string }) => e.id)).not.toContain(
      conference.id,
    );
    giveLuma({ events: [conference], alone: true }, { scope: "flow_e", dir });
    expect((await ask("/calendars/events/list?x=1", "flow_e")).entries.map((e: { id: string }) => e.id)).toEqual([
      conference.id,
    ]);
    expect((await ask("/calendars/contacts/list?x=1", "flow_e")).entries).toEqual([]);
    // A flow's own contacts are listed after the fixture's, or alone.
    giveLuma({ contacts: [contact("kim")] }, { scope: "flow_f", dir });
    const contacts = async (scope: string, cursor = "") =>
      (await ask(`/calendars/contacts/list?pagination_cursor=${cursor}`, scope)).entries.map(
        (c: FlowLumaContact) => c.user_id,
      );
    expect(await contacts("flow_f", "page-2")).toEqual(["usr-fixture-6", "usr-kim"]);
    giveLuma({ contacts: [contact("kim")], alone: true }, { scope: "flow_g", dir });
    expect(await contacts("flow_g")).toEqual(["usr-kim"]);
  });

  it("keeps whom Luma takes as guests of the event, waiting if it needs approval", async () => {
    giveLuma({ events: [conference] });
    const add = (body: object) =>
      ask("/events/guests/add", undefined, {
        method: "POST",
        body: JSON.stringify({ event_id: conference.id, ...body }),
      });
    expect(
      await add({
        guests: [{ email: "jane@example.com", name: "Jane" }, { email: "luma-skips@example.com" }],
        approval_status: "pending_approval",
      }),
    ).toEqual({ skipped: [{ email: "luma-skips@example.com" }] });
    await add({ guests: [{ email: "sam@example.com", name: "Sam" }] });
    expect(
      flowLuma()
        .events[0].guests.slice(2)
        .map((g) => [g.user_email, g.approval_status]),
    ).toEqual([
      ["jane@example.com", "pending_approval"],
      ["sam@example.com", "approved"],
    ]);
  });

  it("makes a calendar a webhook when asked, with a secret of its own, and lists it from then on, after the fixture's on PauseAI UK's", async () => {
    giveLuma({});
    const withKey = (key: string, body?: object) => ({
      headers: { "x-luma-api-key": key },
      ...(body && { method: "POST", body: JSON.stringify(body) }),
    });
    const list = async (key: string) => (await ask("/webhooks/list", undefined, withKey(key))).entries;
    // March to Freeze AI's calendar has none till one is made; PauseAI UK's has the fixture's.
    expect(await list("key-for-the-alliance")).toEqual([]);
    expect(await list("fixture")).toMatchObject([{ id: "wh-fixture", secret: "fixture-luma-webhook-secret" }]);
    const make = (key: string, url: string) =>
      fixtureResponse(
        "https://public-api.luma.com/v2/webhooks/create",
        withKey(key, { url, event_types: ["calendar.person.subscribed"] }),
        undefined,
      )!.json();
    const made = await make("key-for-the-alliance", `${ALLIANCE_ORIGIN}/api/luma/webhook`);
    expect(made).toMatchObject({
      id: "wh-made-alliance-1",
      url: `${ALLIANCE_ORIGIN}/api/luma/webhook`,
      event_types: ["calendar.person.subscribed"],
      status: "active",
      secret: "whsec-made-alliance-1",
    });
    expect(await make("key-for-the-alliance", "https://example.org/hook")).toMatchObject({ id: "wh-made-alliance-2" });
    expect(await list("key-for-the-alliance")).toMatchObject([made, { id: "wh-made-alliance-2" }]);
    await make("uk-key", "https://example.org/hook");
    expect(await list("uk-key")).toMatchObject([{ id: "wh-fixture" }, { id: "wh-made-uk-1" }]);
    // A test's own webhooks for a calendar take the place of those it had.
    addToLuma({ webhooks: { alliance: [] } });
    expect(await list("key-for-the-alliance")).toEqual([]);
    expect(await list("uk-key")).toHaveLength(2);
  });

  it("gives one guest by ID, of the test's own event or one it gave a fixture event, and not found for anyone else", async () => {
    giveLuma({ events: [conference], guests: { "evt-fixture": [guest("late")] } });
    const one = (event: string, id: string) =>
      fixtureResponse(`${luma}/events/guests/get?event_id=${event}&id=${id}`, undefined, undefined)!;
    expect(await one(conference.id, "going").json()).toMatchObject({ id: "going", user_email: "going@example.com" });
    expect(await one("evt-fixture", "late").json()).toMatchObject({ id: "late" });
    expect(one(conference.id, "gone").status).toBe(404);
    expect(one("evt-other", "late").status).toBe(404);
    // Its hosts, as given.
    const host = { id: "usr-host", email: "host@example.com", name: "Hostie" };
    giveLuma({ events: [{ ...conference, hosts: [host] }] });
    expect((await ask(`/events/get?event_id=${conference.id}`)).hosts).toEqual([host]);
  });
});

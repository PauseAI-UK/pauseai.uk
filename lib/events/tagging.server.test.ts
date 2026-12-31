import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import type { Row } from "@/tests/build";
import { server } from "@/tests/fixtures/msw";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { query } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { tagUpcomingEvents } from "./tagging.server";
import { eventProblems } from "./sent-copy";
import { publicText } from "@/lib/problems";

// Luma's binding as it is, with listing and applying tags stood in for, so a test can have each throw what Luma never would.
const { listsTags, appliesTag } = vi.hoisted(() => ({ listsTags: vi.fn(), appliesTag: vi.fn() }));
vi.mock("@/lib/server/outside-services/luma-calendar.server", async (original) => {
  const real = await original<typeof import("@/lib/server/outside-services/luma-calendar.server")>();
  listsTags.mockImplementation(real.listEventTags);
  appliesTag.mockImplementation(real.applyEventTag);
  return { ...real, listEventTags: listsTags, applyEventTag: appliesTag };
});

const API = "https://public-api.luma.com/v1/calendars/event-tags";
const CALENDAR_TAGS = ["Big events", "London", "Online", "Oxford"];

/** Luma's tags, answering each apply as `apply` says, noting what it was asked for. */
function fakeLuma(
  apply: (tag: string) => Response = () => HttpResponse.json({ applied_count: 1, skipped_count: 0 }),
  tags = CALENDAR_TAGS,
) {
  const applied: { tag: string; event_ids: string[] }[] = [];
  server.use(
    http.get(`${API}/list`, () =>
      HttpResponse.json({ entries: tags.map((name) => ({ id: `tag-${name}`, name })), has_more: false }),
    ),
    http.post(`${API}/apply`, async ({ request }) => {
      const body = (await request.json()) as { tag: string; event_ids: string[] };
      applied.push(body);
      return apply(body.tag);
    }),
  );
  return applied;
}

async function addEvent(id: string, over: Partial<Row<"luma_events">> & { city?: string | null } = {}) {
  const { city = "Oxford", ...row } = over;
  await addRow("luma_events", {
    id,
    name: `Event ${id}`,
    url: id,
    start_at: "2030-01-01T18:00:00Z",
    location: city && { city },
    location_type: "offline",
    tags: [],
    tags_checked_at: null,
    removed_at: null,
    ...row,
  });
}

const kept = async (id: string) =>
  (
    await query<{ tags: string[]; checked: boolean }>(
      `SELECT tags, tags_checked_at IS NOT NULL AS checked FROM luma_events WHERE id = $1`,
      [id],
    )
  )[0];

describeWithDatabase("tagging upcoming events", () => {
  useTestDatabase();
  beforeEach(() => {
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    vi.stubEnv("LUMA_API_KEY", "key");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("settles every event on a calendar with no tags with none, asking nobody to tag them", async () => {
    const applied = fakeLuma(undefined, []);
    await addEvent("a-oxford");
    await addEvent("b-nowhere", { city: "Norwich" });
    expect(await tagUpcomingEvents()).toEqual({ tagged: 0, requests: 1, unclear: [] });
    expect(applied).toEqual([]);
    expect(await kept("a-oxford")).toEqual({ tags: [], checked: true });
    expect(await kept("b-nowhere")).toEqual({ tags: [], checked: true });
  });

  it("does the same on a calendar whose one tag is staff's to give, for marches", () =>
    inOrganisation(ALLIANCE_ORGANISATION, async () => {
      listsTags.mockResolvedValueOnce(["Marches"]);
      const applied = fakeLuma();
      await addEvent("berlin", { city: "Berlin", name: "Poster making for the Marches" });
      await addEvent("canvass", { city: "San Francisco" });
      expect(await tagUpcomingEvents()).toEqual({ tagged: 0, requests: 1, unclear: [] });
      expect(applied).toEqual([]);
      expect(await kept("berlin")).toEqual({ tags: [], checked: true });
      expect(await kept("canvass")).toEqual({ tags: [], checked: true });
    }));

  it("applies a clear event's tags on Luma and keeps them, once", async () => {
    const applied = fakeLuma();
    await addEvent("a-call", { city: null, location_type: "zoom", name: "Oxford call" });
    await addEvent("b-oxford", { start_at: "2030-01-02T18:00:00Z" });
    expect(await tagUpcomingEvents()).toEqual({ tagged: 2, requests: 4, unclear: [] });
    expect(applied).toEqual([
      { tag: "Online", event_ids: ["a-call"] },
      { tag: "Oxford", event_ids: ["a-call"] },
      { tag: "Oxford", event_ids: ["b-oxford"] },
    ]);
    expect(await kept("b-oxford")).toEqual({ tags: ["Oxford"], checked: true });
    expect(await tagUpcomingEvents()).toEqual({ tagged: 0, requests: 0, unclear: [] });
  });

  it("notes one it can't tell as unclear, once, changing nothing on Luma", async () => {
    const applied = fakeLuma();
    await addEvent("kent", { name: "Kent flyering", city: "Tunbridge Wells" });
    const { unclear, tagged } = await tagUpcomingEvents();
    expect(tagged).toBe(0);
    expect(unclear).toEqual([{ id: "kent" }]);
    expect(applied).toEqual([]);
    expect(await kept("kent")).toEqual({ tags: [], checked: true });
    expect((await tagUpcomingEvents()).unclear).toEqual([]);
  });

  it("leaves alone events past, tagged, removed, another calendar's, settled, or not read since it began", async () => {
    const applied = fakeLuma();
    await addEvent("past", { start_at: "2020-01-01T18:00:00Z" });
    await addEvent("tagged", { tags: ["Big events"] });
    await addEvent("removed", { removed_at: "2026-01-01T00:00:00Z" });
    await addEvent("theirs", { access: "view" });
    await addEvent("settled", { tags_checked_at: "2026-01-01T00:00:00Z" });
    await addEvent("unread", { location_type: null });
    expect(await tagUpcomingEvents()).toEqual({ tagged: 0, requests: 0, unclear: [] });
    expect(applied).toEqual([]);
  });

  it("settles only so many a run, soonest first", async () => {
    const applied = fakeLuma();
    for (let i = 10; i < 22; i++) await addEvent(`event-${i}`, { start_at: `2030-01-${i}T18:00:00Z` });
    expect((await tagUpcomingEvents()).tagged).toBe(10);
    expect(applied.at(-1)).toEqual({ tag: "Oxford", event_ids: ["event-19"] });
    expect((await tagUpcomingEvents()).tagged).toBe(2);
  });

  it("does nothing to Luma from a preview, whose events are a copy of the real ones", async () => {
    vi.stubEnv("DEPLOY_CONTEXT", "deploy-preview");
    const applied = fakeLuma();
    await addEvent("oxford");
    expect(await tagUpcomingEvents()).toEqual({ tagged: 0, requests: 0, unclear: [] });
    expect(applied).toEqual([]);
    expect(await kept("oxford")).toEqual({ tags: [], checked: false });
  });

  it("tags in a fixture build, whose Luma is pretend", async () => {
    vi.stubEnv("DEPLOY_CONTEXT", "");
    vi.stubEnv("DATA_FIXTURES", "1");
    fakeLuma();
    await addEvent("oxford");
    expect((await tagUpcomingEvents()).tagged).toBe(1);
  });

  it("reports an event Luma refuses and tries it again next run, still doing the rest", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    let refuse = true;
    fakeLuma(() =>
      refuse ? new HttpResponse(null, { status: 500 }) : HttpResponse.json({ applied_count: 1, skipped_count: 0 }),
    );
    await addEvent("refused", { name: "Refused", start_at: "2030-01-01T18:00:00Z" });
    await addEvent("kent", { city: "Tunbridge Wells", start_at: "2030-01-02T18:00:00Z" });
    const first = await tagUpcomingEvents();
    expect(first.tagged).toBe(0);
    expect(first.unclear).toHaveLength(1);
    expect(errors.mock.calls.flat().join(" ")).toContain(
      eventProblems.lumaTagRefused({ event: publicText("Refused") }).what,
    );
    expect(await kept("refused")).toEqual({ tags: [], checked: false });
    refuse = false;
    expect((await tagUpcomingEvents()).tagged).toBe(1);
    expect(await kept("refused")).toEqual({ tags: ["Oxford"], checked: true });
    errors.mockRestore();
  });

  it("reports when Luma won't list its tags, settling nothing", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(http.get(`${API}/list`, () => new HttpResponse(null, { status: 500 })));
    await addEvent("oxford");
    expect(await tagUpcomingEvents()).toEqual({ tagged: 0, requests: 0, unclear: [] });
    expect(errors.mock.calls.flat().join(" ")).toContain(eventProblems.lumaTagsUnread().what);
    expect(await kept("oxford")).toEqual({ tags: [], checked: false });
    errors.mockRestore();
  });

  it("throws on anything else going wrong while listing Luma's tags, which is a bug of ours, not Luma failing", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const thrown = new TypeError("entries is undefined");
    listsTags.mockRejectedValueOnce(thrown);
    fakeLuma();
    await addEvent("oxford");
    await expect(tagUpcomingEvents()).rejects.toBe(thrown);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("throws on anything else going wrong while applying a tag, which is a bug of ours, not Luma refusing the event", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const thrown = new TypeError("skipped_count is undefined");
    appliesTag.mockRejectedValueOnce(thrown);
    fakeLuma();
    await addEvent("oxford");
    await expect(tagUpcomingEvents()).rejects.toBe(thrown);
    expect(errors).not.toHaveBeenCalled();
    expect(await kept("oxford")).toEqual({ tags: [], checked: false });
    errors.mockRestore();
  });
});

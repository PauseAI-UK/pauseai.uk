import { beforeEach, expect, it, vi } from "vitest";
import { createSession } from "@/lib/accounts/auth.server";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { conferenceToEdit } from "@/lib/conferences/records.server";
import { watchersOf } from "@/lib/email/watchers.server";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, importFromLuma, useTestDatabase } from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { expectRedirect, requestCookies } from "@/tests/next-headers";
import { conferenceForSignup, signUp } from "@/lib/conferences/signups.server";
import { notifications } from "@/tests/notifications";
import { PAUSECON_SLUG } from "@/lib/conferences/pausecon-uk-2027";
import { decideBedNow, decidePlaceNow, newConference, saveConference, watchConferenceNow } from "./actions";

vi.mock("next/headers", () => import("@/tests/next-headers"));
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));

const JO = "jo@pauseai.uk";

/** A form with `fields`, each a value or several. */
function form(fields: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const one of [value].flat()) data.append(name, one);
  }
  return data;
}

const SAM = { name: "Sam Jones", email: "sam@example.com" };
/** Sam's registration for Saturday's event, waiting for approval. */
const SAMS_PLACE = lumaGuest("evt-saturday", SAM, "2027-01-04T10:00:00Z", true).id;

const PAUSECON = { name: "PauseCon 2027", slug: "pausecon-2027", nights: ["2027-02-26"], events: ["evt-saturday"] };

describeWithDatabase("the conference pages' Server Actions", () => {
  useTestDatabase();

  beforeEach(async () => {
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession(JO));
    // Saturday's event, where Sam waits for a place.
    await importFromLuma({
      events: [
        lumaEvent("evt-saturday", "Saturday", "2027-02-27T10:00:00Z", null, {
          guests: [lumaGuest("evt-saturday", SAM, "2027-01-04T10:00:00Z", true)],
        }),
      ],
    });
  });

  it("change nothing without a session", async () => {
    requestCookies.clear();
    for (const attempt of [
      () => newConference(form(PAUSECON)),
      () => saveConference(form(PAUSECON)),
      () => watchConferenceNow(form({ id: "1", watch: "on" })),
      () =>
        decidePlaceNow(form({ slug: "pausecon-2027", guest: SAMS_PLACE, event: "evt-saturday", decision: "approved" })),
      () => decideBedNow(form({ slug: "pausecon-2027", signup: "1", decision: "approved" })),
    ]) {
      expect(await expectRedirect(attempt)).toBe("/staff/login");
    }
    expect(await query("SELECT id FROM conferences")).toEqual([]);
  });

  it("makes a conference and opens its page, for any staff member", async () => {
    const to = await expectRedirect(() => newConference(form(PAUSECON)));
    const [{ id }] = await query<{ id: number }>("SELECT id::int FROM conferences");
    expect(to).toBe(`/staff/outreach/conferences/${id}`);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    expect(await conferenceToEdit(id)).toEqual({ id, ...PAUSECON });
  });

  it("refuses a new one with no name, with a slug that can't be one, or with one that's taken", async () => {
    expect(await newConference(form({ ...PAUSECON, name: " " }))).toEqual({ ok: false, reason: "no-name" });
    expect(await newConference(form({ ...PAUSECON, slug: "Pause Con" }))).toEqual({ ok: false, reason: "bad-slug" });
    await expectRedirect(() => newConference(form(PAUSECON)));
    expect(await newConference(form({ ...PAUSECON, name: "Another" }))).toEqual({ ok: false, reason: "slug-taken" });
    expect(await query("SELECT name FROM conferences")).toEqual([{ name: "PauseCon 2027" }]);
  });

  it("saves a conference's changes and goes back to its page; refuses no name, and one that's gone", async () => {
    await expectRedirect(() => newConference(form(PAUSECON)));
    const [{ id }] = await query<{ id: number }>("SELECT id::int FROM conferences");
    expect(await saveConference(form({ ...PAUSECON, id: String(id), name: "" }))).toEqual({
      ok: false,
      reason: "no-name",
    });
    expect(await expectRedirect(() => saveConference(form({ id: String(id), name: "PauseCon" })))).toBe(
      `/staff/outreach/conferences/${id}`,
    );
    expect(await conferenceToEdit(id)).toEqual({
      id,
      slug: PAUSECON.slug,
      name: "PauseCon",
      nights: [],
      events: [],
    });
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    expect(await saveConference(form({ id: String(id + 1), name: "PauseCon" }))).toEqual({ ok: false, reason: "gone" });
    // Its ID is the form's own.
    await expect(saveConference(form({ name: "PauseCon" }))).rejects.toThrow();
  });

  it("starts and stops the staff member watching a conference; refuses one that's gone", async () => {
    await expectRedirect(() => newConference(form(PAUSECON)));
    const [{ id }] = await query<{ id: number }>("SELECT id::int FROM conferences");
    const watching = async () => (await watchersOf({ conference: id })).map((watcher) => watcher.email);
    // Whoever made it watches it already.
    expect(await watching()).toEqual([JO]);
    expect(await watchConferenceNow(form({ id: String(id), watch: "off" }))).toEqual({ ok: true });
    expect(await watching()).toEqual([]);
    expect(await watchConferenceNow(form({ id: String(id), watch: "on" }))).toEqual({ ok: true });
    expect(await watching()).toEqual([JO]);
    expect(await watchConferenceNow(form({ id: "99999", watch: "on" }))).toEqual({ ok: false, reason: "gone" });
    await expect(watchConferenceNow(form({ id: "x", watch: "on" }))).rejects.toThrow();
  });

  it("decides a place at a conference's event, for staff who see supporters; throws on a decision that's neither", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    server.use(http.post("https://public-api.luma.com/v1/events/guests/update-status", () => HttpResponse.json({})));
    await saveStaffAccount(JO, ["supporters"], "test");
    await expectRedirect(() => newConference(form(PAUSECON)));
    const decide = (decision: string) =>
      decidePlaceNow(form({ slug: PAUSECON.slug, guest: SAMS_PLACE, event: "evt-saturday", decision }));
    await expect(decide("maybe")).rejects.toThrow();
    revalidatePath.mockClear();
    expect(await decide("approved")).toEqual({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    expect(await decide("declined")).toEqual({ ok: false, reason: "gone" });
    vi.unstubAllEnvs();
  });

  it("decides a bed at a conference, for staff who see supporters; throws on a decision that's neither", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    server.use(http.post("https://public-api.luma.com/v1/events/guests/add", () => HttpResponse.json({})));
    await notifications();
    await saveStaffAccount(JO, ["supporters"], "test");
    await expectRedirect(() => newConference(form({ ...PAUSECON, slug: PAUSECON_SLUG })));
    await signUp((await conferenceForSignup(PAUSECON_SLUG))!, "pausecon-london-2027", {
      name: "Jane Smith",
      email: "jane@example.com",
      phone: null,
      postcode: null,
      addressFirstLine: null,
      consent: false,
      utmSource: null,
      events: ["evt-saturday"],
      bed: true,
      answers: [],
    });
    const [{ id }] = await query<{ id: string }>("SELECT id::text FROM conference_signups");
    const decide = (decision: string) => decideBedNow(form({ slug: PAUSECON_SLUG, signup: id, decision }));
    await expect(decide("maybe")).rejects.toThrow();
    revalidatePath.mockClear();
    expect(await decide("approved")).toEqual({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    expect(await decide("declined")).toEqual({ ok: false, reason: "gone" });
    vi.unstubAllEnvs();
  });
});

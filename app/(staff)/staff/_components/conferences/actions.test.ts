import { beforeEach, expect, it, vi } from "vitest";
import { createSession } from "@/lib/accounts/auth.server";
import { conferencePage, conferenceToEdit } from "@/lib/conferences/records.server";
import { watchersOf } from "@/lib/email/watchers.server";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { expectRedirect, requestCookies } from "@/tests/next-headers";
import { newConference, saveConference, watchConferenceNow } from "./actions";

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

const PAUSECON = { name: "PauseCon 2027", slug: "pausecon-2027", nights: ["2027-02-26"], events: ["evt-saturday"] };

describeWithDatabase("the conference pages' Server Actions", () => {
  useTestDatabase();

  beforeEach(async () => {
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession(JO));
    await query(
      `INSERT INTO luma_events (id, name, url, start_at, access)
       VALUES ('evt-saturday', 'Saturday', 'sat', '2027-02-27T10:00:00Z', 'manage')`,
    );
  });

  it("change nothing without a session", async () => {
    requestCookies.clear();
    for (const attempt of [
      () => newConference(form(PAUSECON)),
      () => saveConference(form(PAUSECON)),
      () => watchConferenceNow(form({ id: "1", watch: "on" })),
    ]) {
      expect(await expectRedirect(attempt)).toBe("/staff/login");
    }
    expect(await conferenceToEdit(PAUSECON.slug)).toBeUndefined();
  });

  it("makes a conference and opens its page, for any staff member", async () => {
    expect(await expectRedirect(() => newConference(form(PAUSECON)))).toBe("/staff/conferences/pausecon-2027");
    expect(revalidatePath).toHaveBeenCalledWith("/staff/conferences");
    expect(await conferenceToEdit(PAUSECON.slug)).toEqual(PAUSECON);
  });

  it("refuses a new one with no name, with a slug that can't be one, or with one that's taken", async () => {
    expect(await newConference(form({ ...PAUSECON, name: " " }))).toEqual({ ok: false, reason: "no-name" });
    expect(await newConference(form({ ...PAUSECON, slug: "Pause Con" }))).toEqual({ ok: false, reason: "bad-slug" });
    await expectRedirect(() => newConference(form(PAUSECON)));
    expect(await newConference(form({ ...PAUSECON, name: "Another" }))).toEqual({ ok: false, reason: "slug-taken" });
    expect((await conferenceToEdit(PAUSECON.slug))!.name).toBe("PauseCon 2027");
  });

  it("saves a conference's changes and goes back to its page; refuses no name, and one that's gone", async () => {
    await expectRedirect(() => newConference(form(PAUSECON)));
    expect(await saveConference(form({ ...PAUSECON, name: "" }))).toEqual({ ok: false, reason: "no-name" });
    expect(await expectRedirect(() => saveConference(form({ slug: PAUSECON.slug, name: "PauseCon" })))).toBe(
      "/staff/conferences/pausecon-2027",
    );
    expect(await conferenceToEdit(PAUSECON.slug)).toEqual({
      slug: PAUSECON.slug,
      name: "PauseCon",
      nights: [],
      events: [],
    });
    expect(revalidatePath).toHaveBeenCalledWith("/staff/conferences", "layout");
    expect(await saveConference(form({ slug: "gone", name: "PauseCon" }))).toEqual({ ok: false, reason: "gone" });
    // Its slug is the form's own.
    await expect(saveConference(form({ name: "PauseCon" }))).rejects.toThrow();
  });

  it("starts and stops the staff member watching a conference; refuses one that's gone", async () => {
    await expectRedirect(() => newConference(form(PAUSECON)));
    const { id } = (await conferencePage(PAUSECON.slug))!;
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
});

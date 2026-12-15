import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createConference } from "@/lib/conferences/records.server";
import { pauseConIsOpen } from "@/lib/conferences/pausecon-uk-2027.server";
import { query } from "@/lib/server/db.server";
import { addRows, describeWithDatabase, importFromLuma, useTestDatabase } from "@/tests/database";
import { notifications } from "@/tests/notifications";
import { POST } from "./route";

/** Posts a body, JSON unless it's a string already, and reads the answer. */
async function signUp(body: unknown) {
  const sent = typeof body === "string" ? body : JSON.stringify(body);
  const res = await POST(new Request("http://localhost/api/pausecon-uk-2027/sign-up", { method: "POST", body: sent }));
  expect(res.status).toBe(200);
  return res.json();
}

/** When each day's event starts. */
const STARTS = {
  saturday: "2027-02-27T10:00:00Z",
  sunday: "2027-02-28T10:00:00Z",
  panel: "2027-02-28T18:30:00Z",
  monday: "2027-03-01T09:30:00Z",
  lobby: "2027-03-02T11:00:00Z",
};

/** The days' events, the panel's places needing approval; `days` of them are the conference's. */
async function pausecon(days = 5) {
  const events = (["saturday", "sunday", "panel", "monday", "lobby"] as const).slice(0, days);
  await addRows(
    "luma_events",
    ...events.map((day) => ({
      id: `evt-${day}`,
      name: `evt-${day}`,
      url: `evt-${day}`,
      start_at: STARTS[day],
      require_approval: day === "panel",
    })),
  );
  await createConference(
    "pausecon-uk-2027",
    { name: "PauseCon UK 2027", nights: [], events: events.map((day) => `evt-${day}`) },
    "jo@pauseai.uk",
  );
}

const jane = {
  turnstileToken: "t",
  days: ["lobby", "panel"],
  bed: "yes",
  name: "Jane Smith",
  email: "jane.smith@example.com",
  phone: "07700 900123",
  uk: "yes",
  postcode: "SW1A 1AA",
  address: "1 High Street",
  conduct: true,
  adult: "yes",
  involved: "I flyer.",
  concerned: "Loss of control.",
  why: "To learn.",
  march: "no",
};

beforeEach(() => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "0xreal");
  vi.stubEnv("LUMA_API_KEY", "key");
  // Before accommodation closes, whatever day the tests run.
  vi.stubEnv("FIXTURE_NOW", "2027-02-12T23:59:59Z");
});
afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("POST /api/pausecon-uk-2027/sign-up", () => {
  useTestDatabase();

  it("signs someone up, and answers each day they ticked, in the days' order, with its page on Luma", async () => {
    const sent = await notifications();
    await pausecon();
    expect(await pauseConIsOpen()).toBe(true);
    expect(await signUp(jane)).toEqual({
      ok: true,
      days: [
        { day: "panel", status: "pending", url: "https://luma.com/evt-panel" },
        { day: "lobby", status: "registered", url: "https://luma.com/evt-lobby" },
      ],
      bed: true,
      waiting: true,
      march: false,
    });
    expect(
      await query(
        `SELECT f.form, f.name, f.address_first_line AS "addressFirstLine", s.bed, jsonb_array_length(s.answers) AS answers
         FROM conference_signups s JOIN form_entries f ON f.id = s.entry_id`,
      ),
    ).toEqual([
      {
        form: "pausecon-london-2027",
        name: "Jane Smith",
        addressFirstLine: "1 High Street",
        bed: "waiting",
        answers: 7,
      },
    ]);
    expect(sent).toHaveLength(1);
    // The same email again is told so.
    expect(await signUp({ ...jane, days: ["saturday"] })).toEqual({ ok: false, reason: "already" });
  });

  it("signs someone who says Yes to the march up for it too, as the march's own form would", async () => {
    await pausecon();
    vi.spyOn(console, "info").mockImplementation(() => {});
    expect(await signUp({ ...jane, march: "yes", consent: true })).toMatchObject({ ok: true, march: true });
    expect(await signUp({ ...jane, email: "ali.khan@example.com", days: ["saturday"], bed: "no" })).toMatchObject({
      ok: true,
    });
    expect(
      await query(
        `SELECT f.form, f.email, f.postcode, f.contact_consent AS consent, g.event_id AS "eventId", g.status
         FROM form_entries f JOIN form_entry_luma g ON g.entry_id = f.id
         WHERE f.form = 'march-2027-04'`,
      ),
    ).toEqual([
      {
        form: "march-2027-04",
        email: "jane.smith@example.com",
        postcode: "SW1A 1AA",
        consent: true,
        eventId: "evt-KUmBRhl5Kha9DKj",
        status: "added",
      },
    ]);
    vi.restoreAllMocks();
  });

  it("says someone is on the march when Luma didn't take them, as the march keeps them for the Luma import", async () => {
    await pausecon();
    vi.stubEnv("LUMA_API_KEY", "");
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await signUp({ ...jane, march: "yes" })).toMatchObject({ ok: true, march: true });
    expect(
      await query(
        "SELECT status FROM form_entry_luma l JOIN form_entries f ON f.id = l.entry_id WHERE f.form = 'march-2027-04'",
      ),
    ).toEqual([{ status: "not-configured" }]);
    vi.restoreAllMocks();
  });

  it("signs no one up for the march twice: a guest on Luma, or someone a form signed up", async () => {
    // Jane is going to the march, as the Luma import copied it.
    const MARCH = "evt-KUmBRhl5Kha9DKj";
    await importFromLuma({
      events: [
        {
          id: MARCH,
          name: "March",
          url: "march",
          start_at: "2027-04-10T12:00:00Z",
          created_at: "2026-11-01T10:00:00Z",
          visibility: "public",
          require_approval: false,
          location_type: "offline",
          geo_address_json: null,
          tags: [],
          guests: [
            {
              id: "gst-jane",
              user_id: "usr-jane",
              user_email: "jane.smith@example.com",
              user_name: "Jane Smith",
              approval_status: "approved",
              registered_at: "2026-12-01T10:00:00Z",
            },
          ],
        },
      ],
    });
    await pausecon();
    vi.spyOn(console, "info").mockImplementation(() => {});
    const [ali] = await addRows("form_entries", {
      form: "march-2027-04",
      name: "Ali Khan",
      email: "Ali.Khan@example.com ",
    });
    await addRows("form_entry_luma", { entry_id: ali.id, event_id: MARCH, status: "added" });
    // Each is told they're on the march, as they are.
    expect(await signUp({ ...jane, march: "yes" })).toMatchObject({ ok: true, march: true });
    expect(
      await signUp({ ...jane, email: "ali.khan@example.com", days: ["saturday"], bed: "no", march: "yes" }),
    ).toMatchObject({ ok: true, march: true });
    expect(await query("SELECT email FROM form_entries WHERE form = 'march-2027-04'")).toEqual([
      { email: "Ali.Khan@example.com " },
    ]);
    vi.restoreAllMocks();
  });

  it("refuses without the spam check, and with a body that isn't JSON", async () => {
    await pausecon();
    expect(await signUp({ ...jane, turnstileToken: undefined })).toEqual({ ok: false, reason: "spam-wait" });
    expect(await signUp({ ...jane, turnstileToken: 7 })).toEqual({ ok: false, reason: "spam-wait" });
    expect(await signUp("not json")).toEqual({ ok: false, reason: "spam-wait" });
    expect(await query("SELECT 1 FROM conference_signups")).toEqual([]);
  });

  it("says what's wrong with a form it can't take", async () => {
    await pausecon();
    expect(await signUp({ ...jane, name: "", adult: "no" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { name: "missing", adult: "under-18" },
    });
  });

  it("refuses a bed once accommodation has closed, and takes the same sign-up without one", async () => {
    vi.stubEnv("FIXTURE_NOW", "2027-02-13T00:00:00Z");
    await pausecon();
    expect(await signUp(jane)).toEqual({ ok: false, reason: "invalid", fields: { bed: "closed" } });
    expect(await signUp({ ...jane, bed: "no" })).toMatchObject({ ok: true, bed: false });
  });

  it("isn't open until staff have made the conference, with an event for each day", async () => {
    expect(await pauseConIsOpen()).toBe(false);
    expect(await signUp(jane)).toEqual({ ok: false, reason: "not-open" });
    await pausecon(4);
    expect(await pauseConIsOpen()).toBe(false);
    expect(await signUp(jane)).toEqual({ ok: false, reason: "not-open" });
  });
});

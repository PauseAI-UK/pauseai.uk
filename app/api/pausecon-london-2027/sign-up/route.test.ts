import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createConference } from "@/lib/conferences/records.server";
import { pauseConIsOpen } from "@/lib/conferences/pausecon-london-2027.server";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { notifications } from "@/tests/notifications";
import { POST } from "./route";

/** Posts a body, JSON unless it's a string already, and reads the answer. */
async function signUp(body: unknown) {
  const sent = typeof body === "string" ? body : JSON.stringify(body);
  const res = await POST(
    new Request("http://localhost/api/pausecon-london-2027/sign-up", { method: "POST", body: sent }),
  );
  expect(res.status).toBe(200);
  return res.json();
}

/** The days' events, the panel's places needing approval; `days` of them are the conference's. */
async function pausecon(days = 5) {
  const events = ["saturday", "sunday", "panel", "monday", "lobby"].slice(0, days);
  for (const [i, day] of events.entries()) {
    await query(
      `INSERT INTO luma_events (id, name, url, start_at, access, require_approval)
       VALUES ($1, $1, $1, $2, 'manage', $3)`,
      [`evt-${day}`, `2027-02-2${i}T10:00:00Z`, day === "panel"],
    );
  }
  await createConference(
    "pausecon-london-2027",
    { name: "PauseCon London 2027", nights: [], events: events.map((day) => `evt-${day}`) },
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
  march: true,
};

beforeEach(() => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "0xreal");
  vi.stubEnv("LUMA_API_KEY", "key");
  // Before accommodation closes, whatever day the tests run.
  vi.stubEnv("FIXTURE_NOW", "2027-02-12T23:59:59Z");
});
afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("POST /api/pausecon-london-2027/sign-up", () => {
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

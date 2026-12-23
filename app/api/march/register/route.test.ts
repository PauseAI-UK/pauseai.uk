import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase, withDatabaseDown } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import { POST } from "./route";
import { serverProblems } from "@/lib/server/copy";
import { lumaProblems } from "@/lib/server/outside-services/luma-copy";

/** Posts a body, JSON unless it's a string already, and reads the answer. */
async function registerForMarch(body: unknown) {
  const sent = typeof body === "string" ? body : JSON.stringify(body);
  const res = await POST(new Request("http://localhost/api/march/register", { method: "POST", body: sent }));
  expect(res.status).toBe(200);
  return res.json();
}

const ADD = "https://public-api.luma.com/v1/events/guests/add";
const person = { name: "Testy McTestface", email: "testy@example.org", phone: "", city: "", postcode: "" };

/** The sign-ups kept, with what Luma said. */
const entries = () =>
  query(
    `SELECT f.form, f.name, f.email, f.phone, f.city, f.postcode, f.contact_consent AS consent, f.utm_source AS "utmSource",
       g.event_id AS "eventId", g.status
     FROM form_entries f LEFT JOIN form_entry_luma g ON g.entry_id = f.id ORDER BY f.id`,
  );

beforeEach(() => {
  vi.stubEnv("LUMA_API_KEY", "key");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describeWithDatabase("POST /api/march/register", () => {
  useTestDatabase();

  it("adds the person to the march's event, giving Luma their name and email, and keeps the rest", async () => {
    let body: unknown;
    server.use(
      // The event asks nothing of those who register.
      http.get("https://public-api.luma.com/v1/events/get", () =>
        HttpResponse.json({ require_approval: false, hosts: [], registration_questions: [] }),
      ),
      http.post(ADD, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    const full = {
      ...person,
      phone: "07700 900000",
      // Left out, as the form asks no city.
      city: "Leeds",
      postcode: "ls1 1aa",
      consent: true,
      utmSource: "nl",
    };
    expect(await registerForMarch(full)).toEqual({ ok: true });
    expect(body).toEqual({
      event_id: "evt-KUmBRhl5Kha9DKj",
      guests: [{ email: "testy@example.org", name: "Testy McTestface" }],
    });
    expect(await entries()).toEqual([
      {
        form: "march-2027-04",
        name: "Testy McTestface",
        email: "testy@example.org",
        phone: "+447700900000",
        city: null,
        postcode: "LS1 1AA",
        consent: true,
        utmSource: "nl",
        eventId: "evt-KUmBRhl5Kha9DKj",
        status: "added",
      },
    ]);
    expect(console.info).toHaveBeenCalledWith(expect.stringMatching(/^\[march\] Kept sign-up \d+: Luma added\.$/));
    // And they're a supporter.
    expect(await query("SELECT matched_value FROM supporter_links WHERE form_entry_id IS NOT NULL")).toEqual([
      { matched_value: "testy@example.org" },
    ]);
  });

  it("gives Luma their postcode when the march's event asks for it", async () => {
    let body: unknown;
    server.use(
      http.get("https://public-api.luma.com/v1/events/get", () =>
        HttpResponse.json({
          require_approval: false,
          hosts: [],
          registration_questions: [{ id: "q-postcode", label: "Your postcode" }],
        }),
      ),
      http.post(ADD, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    expect(await registerForMarch({ ...person, postcode: "ls1 1aa" })).toEqual({ ok: true });
    expect(body).toMatchObject({
      guests: [{ email: "testy@example.org", registration_answers: [{ question_id: "q-postcode", value: "LS1 1AA" }] }],
    });
  });

  it("adds them to the march itself in production", async () => {
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    let body: unknown;
    server.use(
      http.post(ADD, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    expect(await registerForMarch(person)).toEqual({ ok: true });
    expect(body).toMatchObject({ event_id: "evt-KUmBRhl5Kha9DKj" });
    expect(await entries()).toMatchObject([{ eventId: "evt-KUmBRhl5Kha9DKj", status: "added" }]);
  });

  it("still says it worked when the sign-up can't be kept, as Luma has them", async () => {
    expect(await withDatabaseDown(() => registerForMarch(person))).toEqual({ ok: true });
    expect(console.error).toHaveBeenCalledWith(serverProblems.signUpNotKept().what, expect.any(String));
  });

  it("says why it won't take a name or email", async () => {
    expect(await registerForMarch({ ...person, email: "testy" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { email: "invalid" },
    });
    expect((await registerForMarch(null)).ok).toBe(false);
    expect((await registerForMarch("not JSON")).ok).toBe(false);
    expect(await entries()).toEqual([]);
  });

  it("tells a bot it worked, without adding anyone", async () => {
    let called = false;
    server.use(
      http.post(ADD, () => {
        called = true;
        return HttpResponse.json({ skipped: [] });
      }),
    );
    expect(await registerForMarch({ ...person, website: "https://spam.example.org" })).toEqual({ ok: true });
    expect(called).toBe(false);
    expect(await entries()).toEqual([]);
    expect(console.info).toHaveBeenCalledWith("[march] Honeypot filled in; ignoring the sign-up.");
  });

  it("takes a blank honeypot as a person", async () => {
    expect(await registerForMarch({ ...person, website: "  " })).toEqual({ ok: true });
  });

  it("says they're registered when Luma skips the guest, keeping what they gave, and logs it as the person's choice rather than an error", async () => {
    expect(await registerForMarch({ ...person, email: "luma-skips@example.org" })).toEqual({ ok: true });
    expect(await entries()).toEqual([expect.objectContaining({ email: "luma-skips@example.org", status: "skipped" })]);
    expect(console.info).toHaveBeenCalledWith(expect.stringMatching(/^\[march\] Kept sign-up \d+: Luma skipped\.$/));
    expect(console.error).not.toHaveBeenCalled();
  });

  it("says they're registered when Luma fails, keeping them for the Luma import to register", async () => {
    expect(await registerForMarch({ ...person, email: "luma-fails@example.org" })).toEqual({ ok: true });
    expect(await entries()).toEqual([expect.objectContaining({ email: "luma-fails@example.org", status: "failed" })]);
    expect(console.error).toHaveBeenCalledWith(
      lumaProblems.lumaRefusedGuest().what,
      "Luma answered 500: Fixture failure",
    );
  });

  it("says they're registered when there's no Luma key, keeping them for the import to send once there is", async () => {
    vi.stubEnv("LUMA_API_KEY", undefined);
    expect(await registerForMarch(person)).toEqual({ ok: true });
    expect(console.error).toHaveBeenCalledWith(serverProblems.lumaNotConfigured().what);
    expect(await entries()).toEqual([expect.objectContaining({ status: "not-configured" })]);
  });
});

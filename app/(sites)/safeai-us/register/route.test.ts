import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { serverProblems } from "@/lib/server/copy";
import { query, transaction } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { folderOf } from "@/lib/site-hosts";
import { storePostalCodes } from "@/lib/supporters/postal-codes.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import * as formEntries from "@/lib/supporters/form-entries.server";
import { POST } from "./route";

vi.mock("@/lib/supporters/form-entries.server", { spy: true });

const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Where the route is in the app, which the proxy puts a post to March to Freeze AI's /register into. */
const ROUTE = `${folderOf(ALLIANCE_ORGANISATION)}/register`;

/** Posts a body, JSON unless it's a string already, to `host`, and reads the answer. */
async function register(body: unknown, host = "deploy-preview-1--pauseaiuk.netlify.app") {
  const sent = typeof body === "string" ? body : JSON.stringify(body);
  const res = await POST(new Request(`https://${host}${ROUTE}`, { method: "POST", body: sent }));
  expect(res.status).toBe(200);
  return res.json();
}

const person = {
  name: "Jane Smith",
  email: "jane.smith@example.com",
  phone: "",
  postcode: "94103",
  turnstileToken: "t",
};

const alliance = <T>(work: () => Promise<T>) => inOrganisation(ALLIANCE_ORGANISATION, work);

/** The sign-ups March to Freeze AI keeps. */
const entries = () =>
  alliance(() =>
    query(
      `SELECT form, name, email, phone, city, postcode, contact_consent AS consent, utm_source AS "utmSource"
       FROM form_entries ORDER BY id`,
    ),
  );

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0xsite");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "0xreal");
  vi.stubEnv("LUMA_API_KEY", "k");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describeWithDatabase("POST /register at March to Freeze AI's address", () => {
  useTestDatabase();

  it("keeps the sign-up as one of March to Freeze AI's form entries, and makes them its supporter, at any address", async () => {
    const full = { ...person, phone: "(415) 555-0100", city: "San Francisco", consent: true, utmSource: "nl" };
    expect(await register(full)).toEqual({ ok: true });
    expect(await register({ ...person, email: "sam@example.com" }, ALLIANCE_HOST)).toEqual({ ok: true });
    expect(await entries()).toEqual([
      {
        form: "march-freeze",
        name: "Jane Smith",
        email: "jane.smith@example.com",
        phone: "+14155550100",
        city: null,
        postcode: "94103",
        consent: true,
        utmSource: "nl",
      },
      expect.objectContaining({ email: "sam@example.com", phone: null, consent: false }),
    ]);
    expect(console.info).toHaveBeenCalledWith(expect.stringMatching(/^\[march\] Kept sign-up \d+: Luma added\.$/));
    expect(await alliance(() => query("SELECT matched_value FROM supporter_links ORDER BY 1"))).toEqual([
      { matched_value: "jane.smith@example.com" },
      { matched_value: "sam@example.com" },
    ]);
    // Nothing of it is PauseAI UK's.
    expect(await query("SELECT 1 FROM form_entries")).toEqual([]);
    expect(await query("SELECT 1 FROM supporters")).toEqual([]);
  });

  it("adds them to the march's Luma event, keeping what Luma said; or, with no Luma key yet, keeps them for the import to send", async () => {
    let asked: unknown;
    server.use(
      http.post("https://public-api.luma.com/v1/events/guests/add", async ({ request }) => {
        asked = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    expect(await register(person)).toEqual({ ok: true });
    expect(asked).toMatchObject({ event_id: "evt-bIbpR6iCtyjwORE" });
    vi.stubEnv("LUMA_API_KEY", "");
    expect(await register({ ...person, email: "sam@example.com" })).toEqual({ ok: true });
    expect(await alliance(() => query("SELECT event_id, status FROM form_entry_luma ORDER BY entry_id"))).toEqual([
      { event_id: "evt-bIbpR6iCtyjwORE", status: "added" },
      { event_id: "evt-bIbpR6iCtyjwORE", status: "not-configured" },
    ]);
    expect(console.error).toHaveBeenCalledWith(serverProblems.lumaNotConfigured().what);
  });

  it("is a yes to texts when the box is ticked, and its email a yes to the newsletter either way", async () => {
    await register({ ...person, phone: "415 555 0100", consent: true });
    await register({ ...person, email: "sam@example.com", phone: "415 555 0101" });
    expect(
      await alliance(() => query("SELECT address, way, topic, send, reason FROM consent_answers ORDER BY address")),
    ).toEqual([
      { address: "+14155550100", way: "text", topic: "newsletter", send: "yes", reason: "asked" },
      { address: "+14155550101", way: "text", topic: "newsletter", send: "no", reason: "declined" },
      { address: person.email, way: "email", topic: "newsletter", send: "yes", reason: "gave-email" },
      { address: "sam@example.com", way: "email", topic: "newsletter", send: "yes", reason: "gave-email" },
    ]);
  });

  it("needn't have a ZIP code: one given is kept as five digits, whether or not the list has it, and one that isn't a ZIP code is left out", async () => {
    await alliance(() =>
      transaction((db) =>
        storePostalCodes(
          [{ code: "94103", place: "San Francisco", region: "CA", latitude: 37.7725, longitude: -122.4147 }],
          db,
        ),
      ),
    );
    expect(await register({ ...person, postcode: "" })).toEqual({ ok: true });
    expect(await register({ ...person, email: "sam@example.com", postcode: "94103-1234" })).toEqual({ ok: true });
    expect(await register({ ...person, email: "ana@example.com", postcode: "00000" })).toEqual({ ok: true });
    expect(await register({ ...person, email: "tom@example.com", postcode: "SW1A 1AA" })).toEqual({ ok: true });
    expect((await entries()).map((entry) => entry.postcode)).toEqual([null, "94103", "00000", null]);
  });

  it("says what's wrong with each field, by the US's rules, keeping nothing", async () => {
    expect(await register({ ...person, email: "jane", phone: "07700 900000" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { email: "invalid", phone: "invalid" },
    });
    expect(await register({ turnstileToken: "t" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { name: "missing", email: "missing" },
    });
    expect(await entries()).toEqual([]);
  });

  it("takes a body that isn't JSON, or isn't a form, as an empty one, and reports the first", async () => {
    expect(await register("not JSON")).toEqual({ ok: false, reason: "spam-wait" });
    expect(console.error).toHaveBeenCalledWith(serverProblems.badBody({ from: "The march form" }).what);
    expect(await register(null)).toEqual({ ok: false, reason: "spam-wait" });
    expect(await register(7)).toEqual({ ok: false, reason: "spam-wait" });
  });

  it("is past the spam check: no token waits, and one Turnstile refuses fails", async () => {
    expect(await register({ ...person, turnstileToken: undefined })).toEqual({ ok: false, reason: "spam-wait" });
    expect(await register({ ...person, turnstileToken: 7 })).toEqual({ ok: false, reason: "spam-wait" });
    server.use(
      http.post(VERIFY, () => HttpResponse.json({ success: false, "error-codes": ["invalid-input-response"] })),
    );
    expect(await register(person)).toEqual({ ok: false, reason: "spam-failed" });
    expect(await entries()).toEqual([]);
  });

  it("tells a bot that fills in the hidden field it worked, keeping nothing, and takes a blank one as a person's", async () => {
    expect(await register({ ...person, website: "https://spam.example.org", turnstileToken: undefined })).toEqual({
      ok: true,
    });
    expect(console.info).toHaveBeenCalledWith("[march] Honeypot filled in; ignoring the sign-up.");
    expect(await entries()).toEqual([]);
    expect(await register({ ...person, website: "  " })).toEqual({ ok: true });
    expect(await register({ ...person, email: "sam@example.com", website: 7 })).toEqual({ ok: true });
    expect(await entries()).toHaveLength(2);
  });

  it("still says they're registered when the sign-up can't be kept, as Luma has them and has emailed them", async () => {
    vi.mocked(formEntries.addFormEntry).mockRejectedValueOnce(new Error("The database is down"));
    expect(await register(person)).toEqual({ ok: true });
    expect(console.error).toHaveBeenCalledWith(serverProblems.signUpNotKept().what, expect.any(String));
    expect(await entries()).toEqual([]);
  });
});

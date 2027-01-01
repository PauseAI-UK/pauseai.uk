import { ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION, type Organisation } from "@/lib/organisations";
import { http, HttpResponse } from "msw";
import { MARCHES } from "@/lib/marches";
import { serverProblems } from "@/lib/server/copy";
import { query, transaction } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { folderOf } from "@/lib/site-hosts";
import { storePostalCodes } from "@/lib/supporters/postal-codes.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import { POST } from "./route";

/** Where the routes are in the app, which the proxy puts a post to March to Freeze AI's /register/… into. */
const ROUTES = `${folderOf(ALLIANCE_ORGANISATION)}/register`;

/** Posts a body, JSON unless it's a string already, to sign-up `signup`'s route at March to Freeze AI's address. */
function post(signup: string, body: unknown) {
  const sent = typeof body === "string" ? body : JSON.stringify(body);
  const request = new Request(`${ALLIANCE_ORIGIN}${ROUTES}/${signup}`, { method: "POST", body: sent });
  return POST(request, { params: Promise.resolve({ signup }) });
}

/** The same, and reads the answer, which is a 200. */
async function register(signup: string, body: unknown) {
  const res = await post(signup, body);
  expect(res.status).toBe(200);
  return res.json();
}

const person = { name: "Jane Smith", email: "jane.smith@example.com", phone: "", turnstileToken: "t" };

/** The sign-ups `organisation` keeps. */
const entries = (organisation: Organisation) =>
  inOrganisation(organisation, () =>
    query(
      `SELECT form, name, email, phone, city, postcode, contact_consent AS consent, utm_source AS "utmSource"
       FROM form_entries ORDER BY id`,
    ),
  );

/** What Luma said of each sign-up `organisation` keeps. */
const registered = (organisation: Organisation) =>
  inOrganisation(organisation, () => query("SELECT event_id, status FROM form_entry_luma ORDER BY entry_id"));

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

describeWithDatabase("POST /register/… at March to Freeze AI's address", () => {
  useTestDatabase();

  it("keeps a sign-up for London's march as PauseAI UK's, read by the UK's rules, and registers it on that march's Luma event", async () => {
    let asked: unknown;
    server.use(
      http.post("https://public-api.luma.com/v1/events/guests/add", async ({ request }) => {
        asked = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    // A city sent is left out, as no march's form asks one.
    const full = { ...person, phone: "07700 900123", city: "Camden", postcode: "nw1 7aa", consent: true };
    expect(await register("london", { ...full, utmSource: "freeze" })).toEqual({ ok: true });
    expect(await entries(PAUSEAI_UK_ORGANISATION)).toEqual([
      {
        form: MARCHES["uk-2027-04"].form,
        name: "Jane Smith",
        email: "jane.smith@example.com",
        phone: "+447700900123",
        city: null,
        postcode: "NW1 7AA",
        consent: true,
        utmSource: "freeze",
      },
    ]);
    expect(asked).toMatchObject({ event_id: MARCHES["uk-2027-04"].lumaEventId });
    expect(await registered(PAUSEAI_UK_ORGANISATION)).toEqual([
      { event_id: MARCHES["uk-2027-04"].lumaEventId, status: "added" },
    ]);
    // She's PauseAI UK's supporter, and nothing of her is March to Freeze AI's.
    expect(await query("SELECT matched_value FROM supporter_links")).toEqual([
      { matched_value: "jane.smith@example.com" },
    ]);
    expect(await entries(ALLIANCE_ORGANISATION)).toEqual([]);
    expect(await inOrganisation(ALLIANCE_ORGANISATION, () => query("SELECT 1 FROM supporters"))).toEqual([]);
  });

  it("keeps a sign-up for Oslo's march as March to Freeze AI's, with a number from Norway and no postal code, whatever is sent, and registers it on Oslo's Luma event", async () => {
    let asked: unknown;
    server.use(
      http.post("https://public-api.luma.com/v1/events/guests/add", async ({ request }) => {
        asked = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    const sent = { ...person, phone: "22 12 34 56", phoneCountry: "NO", postcode: "0150", consent: true };
    expect(await register("oslo", sent)).toEqual({ ok: true });
    expect(await entries(ALLIANCE_ORGANISATION)).toMatchObject([
      { form: "march-freeze", email: "jane.smith@example.com", phone: "+4722123456", postcode: null, consent: true },
    ]);
    const { lumaEventId } = MARCHES["freeze-oslo"];
    expect(asked).toMatchObject({ event_id: lumaEventId });
    expect(await registered(ALLIANCE_ORGANISATION)).toEqual([{ event_id: lumaEventId, status: "added" }]);
  });

  it("keeps a sign-up for New York's march as March to Freeze AI's, on the form San Francisco's is kept as, and registers it on New York's own Luma event", async () => {
    let asked: unknown;
    server.use(
      http.post("https://public-api.luma.com/v1/events/guests/add", async ({ request }) => {
        asked = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    expect(await register("new-york", { ...person, postcode: "10001" })).toEqual({ ok: true });
    expect(await entries(ALLIANCE_ORGANISATION)).toMatchObject([
      { form: MARCHES["freeze-2027-02"].form, email: "jane.smith@example.com", postcode: "10001" },
    ]);
    const { lumaEventId } = MARCHES["freeze-new-york"];
    expect(asked).toMatchObject({ event_id: lumaEventId });
    expect(await registered(ALLIANCE_ORGANISATION)).toEqual([{ event_id: lumaEventId, status: "added" }]);
    expect(await entries(PAUSEAI_UK_ORGANISATION)).toEqual([]);
  });

  it("takes London's without the spam check, as its own page does, and refuses a number it can't read", async () => {
    expect(await register("london", { ...person, turnstileToken: undefined })).toEqual({ ok: true });
    expect(await register("london", { ...person, phone: "12345" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { phone: "invalid" },
    });
  });

  it("keeps a sign-up for no march in the US as March to Freeze AI's, registered for no Luma event, its ZIP code one of the list's", async () => {
    await inOrganisation(ALLIANCE_ORGANISATION, () =>
      transaction((db) =>
        storePostalCodes([{ code: "85004", place: "Phoenix", region: "AZ", latitude: 33.45, longitude: -112.07 }], db),
      ),
    );
    const ana = { ...person, name: "Ana Lopez", email: "ana.lopez@example.com", phone: "(602) 555-0100" };
    expect(await register("elsewhere-us", { ...ana, postcode: "85004", consent: true })).toEqual({ ok: true });
    expect(await register("elsewhere-us", { ...ana, postcode: "00000" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { postcode: "unknown" },
    });
    // It has to have one, and one that's a ZIP code.
    expect(await register("elsewhere-us", { ...ana, postcode: "" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { postcode: "missing" },
    });
    expect(await register("elsewhere-us", { ...ana, postcode: "SW1A 1AA" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { postcode: "invalid" },
    });
    expect(await entries(ALLIANCE_ORGANISATION)).toEqual([
      {
        form: "march-interest",
        name: "Ana Lopez",
        email: "ana.lopez@example.com",
        phone: "+16025550100",
        city: null,
        postcode: "85004",
        consent: true,
        utmSource: null,
      },
    ]);
    expect(await registered(ALLIANCE_ORGANISATION)).toEqual([]);
    expect(console.info).toHaveBeenCalledWith(expect.stringMatching(/^\[march\] Kept sign-up \d+: Luma \.$/));
    // Her email is a yes to its newsletter, and her tick to its texts, as on its march's sign-up.
    expect(
      await inOrganisation(ALLIANCE_ORGANISATION, () =>
        query("SELECT address, way, topic, send, reason FROM consent_answers ORDER BY address"),
      ),
    ).toEqual([
      { address: "+16025550100", way: "text", topic: "newsletter", send: "yes", reason: "asked" },
      { address: "ana.lopez@example.com", way: "email", topic: "newsletter", send: "yes", reason: "gave-email" },
    ]);
    expect(await entries(PAUSEAI_UK_ORGANISATION)).toEqual([]);
  });

  it("keeps a sign-up for no march in the UK as PauseAI UK's, with a postcode it has to have, registered for no Luma event", async () => {
    const tom = { ...person, name: "Tom Brown", email: "tom.brown@example.com" };
    expect(await register("elsewhere-gb", { ...tom, postcode: "m1 1ae", consent: true })).toEqual({ ok: true });
    // One PauseAI UK hasn't looked up is taken, as it has no list of them all.
    expect(await register("elsewhere-gb", { ...tom, email: "sam@example.com", postcode: "EH1 1YZ" })).toEqual({
      ok: true,
    });
    expect(await register("elsewhere-gb", { ...tom, email: "ana@example.com" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { postcode: "missing" },
    });
    expect(await register("elsewhere-gb", { ...tom, email: "ana@example.com", postcode: "85004" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { postcode: "invalid" },
    });
    expect(await entries(PAUSEAI_UK_ORGANISATION)).toEqual([
      {
        form: "march-interest",
        name: "Tom Brown",
        email: "tom.brown@example.com",
        phone: null,
        city: null,
        postcode: "M1 1AE",
        consent: true,
        utmSource: null,
      },
      expect.objectContaining({ email: "sam@example.com", city: null, postcode: "EH1 1YZ", consent: false }),
    ]);
    expect(await registered(PAUSEAI_UK_ORGANISATION)).toEqual([]);
    // His tick is a yes to PauseAI UK's Updates by email, and Sam's box left unticked a no.
    expect(
      await query("SELECT address, send, reason FROM consent_answers WHERE way = 'email' ORDER BY address"),
    ).toEqual([
      { address: "sam@example.com", send: "no", reason: "declined" },
      { address: "tom.brown@example.com", send: "yes", reason: "asked" },
    ]);
    expect(await entries(ALLIANCE_ORGANISATION)).toEqual([]);
  });

  it("keeps a sign-up for no march from any other country as March to Freeze AI's, with the city picked, by its name and its id, and no number or postal code, as a yes to its emails", async () => {
    const lena = { ...person, name: "Lena Meyer", email: "lena.meyer@example.com" };
    // A number and a postal code sent are left out, as it asks neither, and so is a tick, as it has no box.
    const full = { ...lena, phone: "030 1234567", postcode: "10115", country: "DE", city: 2950159, consent: true };
    expect(await register("elsewhere-world", full)).toEqual({ ok: true });
    expect(
      await inOrganisation(ALLIANCE_ORGANISATION, () =>
        query(
          `SELECT form, name, email, phone, city, geonames_id, postcode, contact_consent AS consent
           FROM form_entries ORDER BY id`,
        ),
      ),
    ).toEqual([
      {
        form: "march-interest-city",
        name: "Lena Meyer",
        email: "lena.meyer@example.com",
        phone: null,
        city: "Berlin",
        geonames_id: 2950159,
        postcode: null,
        consent: false,
      },
    ]);
    expect(await registered(ALLIANCE_ORGANISATION)).toEqual([]);
    // Where her city is is kept, which places her.
    expect(
      await inOrganisation(ALLIANCE_ORGANISATION, () =>
        query("SELECT p.place, p.basis, p.given, p.latitude, p.longitude FROM supporter_place p"),
      ),
    ).toEqual([{ place: "Berlin", basis: "city", given: "Berlin", latitude: 52.52437, longitude: 13.41053 }]);
    // Signing up is the yes: her email is a yes to its newsletter, as anyone's who gives one is.
    expect(
      await inOrganisation(ALLIANCE_ORGANISATION, () =>
        query("SELECT address, way, topic, send, reason FROM consent_answers ORDER BY address"),
      ),
    ).toEqual([
      { address: "lena.meyer@example.com", way: "email", topic: "newsletter", send: "yes", reason: "gave-email" },
    ]);
    expect(await entries(PAUSEAI_UK_ORGANISATION)).toEqual([]);
  });

  it("refuses a sign-up from any other country without a city of the list's, in the country it says", async () => {
    const lena = { ...person, name: "Lena Meyer", email: "lena.meyer@example.com" };
    // None picked, as when its name was typed and not picked.
    expect(await register("elsewhere-world", { ...lena, country: "DE", city: null })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { city: "missing" },
    });
    // Berlin isn't in France, and no city has the id 1.
    for (const sent of [
      { country: "FR", city: 2950159 },
      { country: "DE", city: 1 },
    ]) {
      expect(await register("elsewhere-world", { ...lena, ...sent }), JSON.stringify(sent)).toEqual({
        ok: false,
        reason: "invalid",
        fields: { city: "unknown" },
      });
    }
    expect(await entries(ALLIANCE_ORGANISATION)).toEqual([]);
  });

  it("is past the spam check for a sign-up for no march, in any country, and tells a bot it worked", async () => {
    expect(
      await register("elsewhere-world", { ...person, country: "DE", city: 2950159, turnstileToken: undefined }),
    ).toEqual({ ok: false, reason: "spam-wait" });
    expect(await register("elsewhere-us", { ...person, postcode: "85004", turnstileToken: undefined })).toEqual({
      ok: false,
      reason: "spam-wait",
    });
    expect(await register("elsewhere-gb", { ...person, turnstileToken: undefined })).toEqual({
      ok: false,
      reason: "spam-wait",
    });
    expect(await register("elsewhere-gb", { ...person, website: "https://spam.example.org" })).toEqual({ ok: true });
    expect(await entries(PAUSEAI_UK_ORGANISATION)).toEqual([]);
  });

  it("takes a body that isn't JSON as an empty form, which the spam check refuses, and reports it", async () => {
    expect(await register("elsewhere-gb", "not JSON")).toEqual({ ok: false, reason: "spam-wait" });
    expect(console.error).toHaveBeenCalledWith(serverProblems.badBody({ from: "The march form" }).what);
  });

  it("is a 404 at a path that's no sign-up's", async () => {
    expect((await post("paris", person)).status).toBe(404);
    expect(await entries(ALLIANCE_ORGANISATION)).toEqual([]);
  });
});

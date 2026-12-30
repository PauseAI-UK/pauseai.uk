import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { MARCHES } from "@/lib/marches";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION, type Organisation } from "@/lib/organisations";
import { query } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import { POST } from "./route";

/** Posts a sign-up named `signup` to pauseai.uk. */
function post(signup: string, body: object) {
  const address = `https://pauseai.uk/api/march/register/${signup}`;
  const request = new Request(address, { method: "POST", body: JSON.stringify(body) });
  return POST(request, { params: Promise.resolve({ signup }) });
}

const jane = { name: "Jane Smith", email: "jane.smith@example.com", phone: "", turnstileToken: "t" };

/** The sign-ups `organisation` keeps. */
const entries = (organisation: Organisation) =>
  inOrganisation(organisation, () => query("SELECT form, email FROM form_entries ORDER BY id"));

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

describeWithDatabase("POST /api/march/register/… at pauseai.uk", () => {
  useTestDatabase();

  it("keeps a sign-up for San Francisco's march as March to Freeze AI's, read by the US's rules, and none of it as PauseAI UK's", async () => {
    const added: unknown[] = [];
    server.use(
      http.post("https://public-api.luma.com/v1/events/guests/add", async ({ request }) => {
        added.push(await request.json());
        return HttpResponse.json({ skipped: [] });
      }),
    );
    const res = await post("san-francisco", { ...jane, phone: "(415) 555-0100", postcode: "94103", consent: true });
    expect(await res.json()).toEqual({ ok: true });
    expect(
      await inOrganisation(ALLIANCE_ORGANISATION, () => query("SELECT form, email, phone, postcode FROM form_entries")),
    ).toEqual([{ form: MARCHES["freeze-2027-02"].form, email: jane.email, phone: "+14155550100", postcode: "94103" }]);
    expect(await entries(PAUSEAI_UK_ORGANISATION)).toEqual([]);
    expect(await query("SELECT 1 FROM supporters")).toEqual([]);
    // Registered on that march's event alone, where there's a key for its calendar.
    for (const one of added) expect(one).toMatchObject({ event_id: MARCHES["freeze-2027-02"].lumaEventId });
  });

  it("keeps one for no march as PauseAI UK's from the UK, and March to Freeze AI's from anywhere else", async () => {
    const uk = await post("elsewhere-gb", { ...jane, postcode: "M1 1AE" });
    expect(await uk.json()).toEqual({ ok: true });
    const world = await post("elsewhere-world", { ...jane, country: "DE", city: 2950159 });
    expect(await world.json()).toEqual({ ok: true });
    expect(await entries(PAUSEAI_UK_ORGANISATION)).toEqual([{ form: "march-interest", email: jane.email }]);
    expect(await entries(ALLIANCE_ORGANISATION)).toEqual([{ form: "march-interest-city", email: jane.email }]);
  });

  it("is past the spam check for San Francisco's, as it is on that march's own page", async () => {
    const res = await post("san-francisco", { ...jane, turnstileToken: undefined });
    expect(await res.json()).toEqual({ ok: false, reason: "spam-wait" });
    expect(await entries(ALLIANCE_ORGANISATION)).toEqual([]);
  });

  it("is a 404 at a path that's no sign-up's", async () => {
    expect((await post("paris", jane)).status).toBe(404);
  });
});

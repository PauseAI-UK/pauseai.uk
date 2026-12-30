import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { decideBed, nightsLinkOf } from "@/lib/conferences/beds.server";
import { createConference } from "@/lib/conferences/records.server";
import { conferenceForSignup, signUp } from "@/lib/conferences/signups.server";
import { query } from "@/lib/server/db.server";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import { lumaGuestsAdded } from "@/tests/luma-answers";
import { requestCookies } from "@/tests/next-headers";
import { downloadAs } from "@/tests/staff-download";
import { PAUSECON_SLUG } from "@/lib/conferences/pausecon-uk-2027";
import { GET } from "./route";

vi.mock("next/headers", () => import("@/tests/next-headers"));

const URL = "https://pauseai.uk/staff/api/dev-nights";

/** PauseCon, and Jane signed up for it asking for a bed, approved by Jo or still waiting: her sign-up's ID. */
async function jane(approved: boolean): Promise<number> {
  await addRow("luma_events", { id: "evt-sat", name: "Saturday", url: "sat", start_at: "2027-02-27T10:00:00Z" });
  await createConference(
    PAUSECON_SLUG,
    { name: "PauseCon", nights: ["2027-02-26"], events: ["evt-sat"] },
    "jo@pauseai.uk",
  );
  await signUp((await conferenceForSignup(PAUSECON_SLUG))!, "pausecon-london-2027", {
    name: "Jane Smith",
    email: "jane@example.com",
    phone: null,
    postcode: null,
    addressFirstLine: null,
    consent: false,
    utmSource: null,
    events: ["evt-sat"],
    bed: true,
    answers: [],
  });
  const [{ id }] = await query<{ id: number }>("SELECT id::int FROM conference_signups");
  if (approved) await decideBed(PAUSECON_SLUG, id, "approved", "jo@pauseai.uk");
  return id;
}

describeWithDatabase("GET /staff/api/dev-nights", () => {
  useTestDatabase();
  beforeEach(() => {
    requestCookies.clear();
    vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
    vi.stubEnv("LUMA_API_KEY", "key");
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "server-token");
    server.use(
      http.post("https://public-api.luma.com/v1/events/guests/add", () => lumaGuestsAdded()),
      http.post("https://api.postmarkapp.com/email", () => HttpResponse.json({ ErrorCode: 0, MessageID: "m" })),
    );
  });
  afterEach(() => vi.unstubAllEnvs());

  it("in a fixture build, makes a fresh link to an approved bed's nights form and goes to it", async () => {
    vi.stubEnv("DATA_FIXTURES", "1");
    const signup = await jane(true);
    const res = await downloadAs(GET, `${URL}?signup=${signup}`, ["supporters"]);
    expect(res.status).toBe(303);
    const location = res.headers.get("location")!;
    expect(location).toMatch(/^https:\/\/pauseai\.uk\/pausecon-uk-2027\/nights\/[\w-]+$/);
    expect(await nightsLinkOf(PAUSECON_SLUG, location.split("/").at(-1)!)).toMatchObject({ signup, sent: false });
  });

  it("is a 404 for a bed that isn't approved, a sign-up that isn't one, and outside a fixture build", async () => {
    vi.stubEnv("DATA_FIXTURES", "1");
    const signup = await jane(false);
    expect((await downloadAs(GET, `${URL}?signup=${signup}`, ["supporters"])).status).toBe(404);
    expect((await downloadAs(GET, `${URL}?signup=x`, ["supporters"])).status).toBe(404);
    expect((await downloadAs(GET, URL, ["supporters"])).status).toBe(404);
    await decideBed(PAUSECON_SLUG, signup, "approved", "jo@pauseai.uk");
    vi.stubEnv("DATA_FIXTURES", "");
    expect((await downloadAs(GET, `${URL}?signup=${signup}`, ["supporters"])).status).toBe(404);
  });
});

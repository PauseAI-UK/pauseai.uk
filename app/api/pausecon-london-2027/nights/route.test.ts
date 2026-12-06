import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { decideBed } from "@/lib/conferences/beds.server";
import { createConference } from "@/lib/conferences/records.server";
import { pauseConNightsLink, pauseConNightsOpened } from "@/lib/conferences/pausecon-nights.server";
import { conferenceForSignup, signUp } from "@/lib/conferences/signups.server";
import { pauseConNightsCopy as copy } from "@/lib/content/pausecon-nights";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import { notifications } from "@/tests/notifications";
import { POST } from "./route";

/** Posts a body, JSON unless it's a string already, and reads the answer. */
async function send(body: unknown) {
  const sent = typeof body === "string" ? body : JSON.stringify(body);
  const res = await POST(
    new Request("http://localhost/api/pausecon-london-2027/nights", { method: "POST", body: sent }),
  );
  expect(res.status).toBe(200);
  return res.json();
}

/**
 * PauseCon, offering two nights, and Jane signed up for it asking for a
 * bed, which Jo approves: the token of the link she's emailed.
 */
async function janeApproved(): Promise<string> {
  const emails = await notifications();
  await query(
    `INSERT INTO luma_events (id, name, url, start_at, access) VALUES ('evt-sat', 'Saturday', 'sat', '2027-02-27T10:00:00Z', 'manage')`,
  );
  await createConference(
    "pausecon-london-2027",
    { name: "PauseCon London 2027", nights: ["2027-02-26", "2027-02-27"], events: ["evt-sat"] },
    "jo@pauseai.uk",
  );
  const conference = (await conferenceForSignup("pausecon-london-2027"))!;
  await signUp(conference, "pausecon-london-2027", {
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
  await decideBed("pausecon-london-2027", id, "approved", "jo@pauseai.uk");
  return /nights\/([\w-]+)/.exec(emails[emails.length - 1].TextBody)![1];
}

const answers = { emergency: "Sam Smith, 07700 900456", nights: ["2027-02-27"], confirm: true };

beforeEach(() => {
  vi.stubEnv("LUMA_API_KEY", "key");
  vi.stubEnv("FIXTURE_NOW", "2027-01-20T10:00:00.000Z");
  server.use(http.post("https://public-api.luma.com/v1/events/guests/add", () => HttpResponse.json({})));
});
afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("POST /api/pausecon-london-2027/nights", () => {
  useTestDatabase();

  it("keeps the nights and answers of the person whose link opened it, once", async () => {
    const token = await janeApproved();
    expect(await pauseConNightsLink(token)).toEqual({
      signup: expect.any(Number),
      name: "Jane Smith",
      offered: ["2027-02-26", "2027-02-27"],
      sent: false,
    });
    expect(await pauseConNightsOpened(token)).toEqual({
      name: "Jane Smith",
      offered: [
        { night: "2027-02-26", label: `Friday 26 February ${copy.nights.first}` },
        { night: "2027-02-27", label: `Saturday 27 February ${copy.nights.last}` },
      ],
    });
    expect(await send({ token, ...answers, together: "Ali Khan" })).toEqual({ ok: true });
    const [kept] = await query<{ nights: string[]; answers: unknown[] }>(
      "SELECT nights::text[] AS nights, answers FROM conference_signups",
    );
    expect(kept.nights).toEqual(["2027-02-27"]);
    expect(kept.answers).toEqual([
      {
        form: "accommodation",
        at: "2027-01-20T10:00:00.000Z",
        question: copy.emergency.label,
        answer: answers.emergency,
      },
      { form: "accommodation", at: "2027-01-20T10:00:00.000Z", question: copy.together.label, answer: "Ali Khan" },
      {
        form: "accommodation",
        at: "2027-01-20T10:00:00.000Z",
        question: copy.confirm.label,
        answer: "Yes",
        fixed: true,
      },
    ]);
    // Sent once: the link says so, and sending again is refused.
    expect(await pauseConNightsOpened(token)).toBe("sent");
    expect(await send({ token, ...answers, nights: ["2027-02-26"] })).toEqual({ ok: false, reason: "sent" });
  });

  it("says what's wrong with answers it can't take, keeping nothing", async () => {
    const token = await janeApproved();
    expect(await send({ token, ...answers, nights: ["2027-03-09"] })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { nights: "missing" },
    });
    expect(await query("SELECT 1 FROM conference_signups WHERE nights IS NOT NULL")).toEqual([]);
  });

  it("refuses a link that's no one's, none at all, and a body that isn't JSON", async () => {
    await janeApproved();
    expect(await send({ token: "not-a-token", ...answers })).toEqual({ ok: false, reason: "gone" });
    expect(await send(answers)).toEqual({ ok: false, reason: "gone" });
    expect(await send("not json")).toEqual({ ok: false, reason: "gone" });
    expect(await pauseConNightsOpened("not-a-token")).toBe("broken");
  });
});

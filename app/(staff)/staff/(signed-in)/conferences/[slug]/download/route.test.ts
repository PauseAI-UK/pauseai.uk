import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import type { NextRequest } from "next/server";
import { decideBed } from "@/lib/conferences/beds.server";
import { phoneNumber, type PhoneNumber } from "@/lib/phone";
import { createConference } from "@/lib/conferences/records.server";
import { conferenceForSignup, signUp } from "@/lib/conferences/signups.server";
import { query } from "@/lib/server/db.server";
import { linkSupporters } from "@/lib/supporters/records.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import { requestCookies } from "@/tests/next-headers";
import { notifications } from "@/tests/notifications";
import { downloadAs } from "@/tests/staff-download";
import { PAUSECON_SLUG } from "@/lib/conferences/pausecon-london-2027";
import { GET } from "./route";

vi.mock("next/headers", () => import("@/tests/next-headers"));

/** The download of conference `slug`'s sign-ups, as Jo, who sees supporters. */
const download = (slug: string, format = "csv") =>
  downloadAs(
    (request: NextRequest) => GET(request, { params: Promise.resolve({ slug }) }),
    `https://pauseai.uk/staff/conferences/${slug}/download?format=${format}`,
    ["supporters"],
  );

/** Someone signing up by the form for Saturday, asking for a bed or not, answering one question: their sign-up's ID. */
async function signs(name: string, email: string, phone: PhoneNumber, bed: boolean): Promise<number> {
  await signUp((await conferenceForSignup(PAUSECON_SLUG))!, "pausecon-london-2027", {
    name,
    email,
    phone,
    postcode: null,
    addressFirstLine: null,
    consent: false,
    utmSource: null,
    events: ["evt-sat"],
    bed,
    answers: [
      { question: "Are you 18 or over?", answer: "Yes", fixed: true },
      { question: "Why do you want to come?", answer: `${name} wants to learn.` },
    ],
  });
  const [{ id }] = await query<{ id: number }>("SELECT max(id)::int AS id FROM conference_signups");
  return id;
}

describeWithDatabase("GET /staff/conferences/<slug>/download", () => {
  useTestDatabase();
  beforeEach(async () => {
    requestCookies.clear();
    vi.stubEnv("LUMA_API_KEY", "key");
    server.use(http.post("https://public-api.luma.com/v1/events/guests/add", () => HttpResponse.json({})));
    await notifications();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("gives every sign-up, by name: each event, the bed, a column for each night, and every answer but those everyone gives", async () => {
    await query(
      `INSERT INTO luma_events (id, name, url, start_at, access) VALUES
         ('evt-sat', 'Training', 'sat', '2027-02-27T10:00:00Z', 'manage'),
         ('evt-lobby', 'Lobby', 'lobby', '2027-03-02T11:00:00Z', 'manage')`,
    );
    await createConference(
      PAUSECON_SLUG,
      { name: "PauseCon", nights: ["2027-02-26", "2027-02-27"], events: ["evt-sat", "evt-lobby"] },
      "jo@pauseai.uk",
    );
    const tom = await signs("Tom Brown", "tom@example.com", phoneNumber("07700 900456")!, true);
    await signs("Ali Khan", "ali@example.com", phoneNumber("07700 900457")!, false);
    await decideBed(PAUSECON_SLUG, tom, "approved", "jo@pauseai.uk");
    // Tom's nights and his answer to the accommodation form, as the form keeps them.
    await query("UPDATE conference_signups SET nights = '{2027-02-27}', answers = answers || $2::jsonb WHERE id = $1", [
      tom,
      JSON.stringify([
        { form: "accommodation", at: "2027-01-20T10:00:00Z", question: "Emergency contact", answer: "Sam Brown" },
      ]),
    ]);
    // Priya registered on Luma alone.
    await query(
      `INSERT INTO luma_people (user_id, email, name) VALUES ('usr-priya', 'priya@example.com', 'Priya Patel')`,
    );
    await query(
      `INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at)
       VALUES ('gst-priya', 'evt-sat', 'usr-priya', 'approved', '2027-01-04T10:00:00Z')`,
    );
    await linkSupporters();
    const res = await download(PAUSECON_SLUG);
    expect(res.status).toBe(200);
    const lines = (await res.text()).replace(/^﻿/, "").trim().split("\r\n");
    expect(lines[0]).toBe(
      "Name,Email,Phone,Sat 10:00 Training,Tue 11:00 Lobby,Accommodation,Fri 26 Feb,Sat 27 Feb,Why do you want to come?,Emergency contact,Signed up",
    );
    expect(lines.slice(1).map((line) => line.replace(/,\d{4}-\d{2}-\d{2}$/, ""))).toEqual([
      // Nobody's going to the lobby. Priya registered on Luma alone, so her address is Luma's, and she gave no number.
      "Ali Khan,ali@example.com,'+447700900457,Going,,,,,Ali Khan wants to learn.,",
      "Priya Patel,priya@example.com,,Going,,,,,,",
      "Tom Brown,tom@example.com,'+447700900456,Going,,Approved,,Yes,Tom Brown wants to learn.,Sam Brown",
    ]);
    const [logged] = await query("SELECT action, details FROM audit_log WHERE action LIKE 'download%'");
    expect(logged).toEqual({
      action: "download conference sign-ups",
      details: { filters: [], format: "csv", rows: 3 },
    });
  });

  it("is a 404 for a conference that isn't there", async () => {
    expect((await download("no-such")).status).toBe(404);
  });
});

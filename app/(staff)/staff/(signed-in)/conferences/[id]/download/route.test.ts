import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import type { NextRequest } from "next/server";
import { decideBed } from "@/lib/conferences/beds.server";
import { phoneNumber, type PhoneNumber } from "@/lib/phone";
import { createConference } from "@/lib/conferences/records.server";
import { conferenceForSignup, signUp } from "@/lib/conferences/signups.server";
import { query } from "@/lib/server/db.server";
import { linkSupporters } from "@/lib/supporters/records.server";
import { addRow, addRows, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import { requestCookies } from "@/tests/next-headers";
import { notifications } from "@/tests/notifications";
import { downloadAs } from "@/tests/staff-download";
import { PAUSECON_SLUG } from "@/lib/conferences/pausecon-uk-2027";
import { GET } from "./route";

vi.mock("next/headers", () => import("@/tests/next-headers"));

/** The download of the sign-ups of the conference the address names (`id`), as Jo, who sees supporters. */
const download = (id: string, format = "csv") =>
  downloadAs(
    (request: NextRequest) => GET(request, { params: Promise.resolve({ id }) }),
    `https://pauseai.uk/staff/conferences/${id}/download?format=${format}`,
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

describeWithDatabase("GET /staff/conferences/<id>/download", () => {
  useTestDatabase();
  beforeEach(async () => {
    requestCookies.clear();
    vi.stubEnv("LUMA_API_KEY", "key");
    server.use(http.post("https://public-api.luma.com/v1/events/guests/add", () => HttpResponse.json({})));
    await notifications();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("gives every sign-up, by name: each event, the bed, a column for each night, and every answer but those everyone gives", async () => {
    await addRows(
      "luma_events",
      { id: "evt-sat", name: "Training", url: "sat", start_at: "2027-02-27T10:00:00Z" },
      { id: "evt-lobby", name: "Lobby", url: "lobby", start_at: "2027-03-02T11:00:00Z" },
    );
    const made = await createConference(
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
    await addRow("luma_people", { user_id: "usr-priya", email: "priya@example.com", name: "Priya Patel" });
    await addRow("luma_guests", {
      id: "gst-priya",
      event_id: "evt-sat",
      user_id: "usr-priya",
      registered_at: "2027-01-04T10:00:00Z",
    });
    await linkSupporters();
    const res = await download(String((made as { id: number }).id));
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

  it("is a 404 for a conference that isn't there, and for an address that names none", async () => {
    expect((await download("1")).status).toBe(404);
    expect((await download("no-such")).status).toBe(404);
  });
});

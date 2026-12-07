import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { watchersOf } from "@/lib/email/watchers.server";
import { query } from "@/lib/server/db.server";
import { hashOf } from "@/lib/supporters/email-settings.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import { notifications } from "@/tests/notifications";
import { PAUSECON_SLUG } from "./pausecon-london-2027";
import { decideBed, keepNights, nightsLinkOf, nightsPath } from "./beds.server";
import { createConference } from "./records.server";
import { conferenceEmailsCopy } from "./sent-copy";
import { conferenceForSignup, signUp } from "./signups.server";

const JO = "jo@pauseai.uk";
const SAM = "sam@pauseai.uk";
const emails = conferenceEmailsCopy;

/** PauseCon's identifier, whose code has a nights form, and another conference's, whose code has none. */
const SLUG = PAUSECON_SLUG;
const NO_FORM = "a-conference";

/** PauseCon, or another conference by `slug`, of one event, offering two nights, made by Jo, who so watches it: its ID. */
async function pausecon(slug = SLUG): Promise<number> {
  await query(
    `INSERT INTO luma_events (id, name, url, start_at, access, require_approval)
     VALUES ('evt-saturday', 'Saturday', 'page-saturday', '2027-02-27T10:00:00Z', 'manage', false)`,
  );
  await createConference(
    slug,
    { name: "PauseCon", nights: ["2027-02-26", "2027-02-27"], events: ["evt-saturday"] },
    JO,
  );
  return (await conferenceForSignup(slug))!.id;
}

/** Someone signing up by the form for Saturday, asking for a bed or not, at PauseCon or `slug`: their sign-up's ID. */
async function signs(name: string, email: string, bed: boolean, slug = SLUG): Promise<number> {
  const conference = (await conferenceForSignup(slug))!;
  await signUp(conference, "pausecon-london-2027", {
    name,
    email,
    phone: null,
    postcode: null,
    addressFirstLine: null,
    consent: false,
    utmSource: null,
    events: ["evt-saturday"],
    bed,
    answers: [],
  });
  const [{ id }] = await query<{ id: number }>(
    `SELECT s.id::int AS id FROM conference_signups s JOIN form_entries f ON f.id = s.entry_id WHERE f.email = $1`,
    [email],
  );
  return id;
}

/** Where sign-up `id`'s bed stands, who decided it, and whether it has a link to the nights form. */
const bedOf = async (id: number) =>
  (
    await query<{ bed: string; by: string | null; decided: boolean; link: string | null }>(
      `SELECT bed, bed_decided_by AS by, bed_decided_at IS NOT NULL AS decided, nights_link_hash AS link
       FROM conference_signups WHERE id = $1`,
      [id],
    )
  )[0];

beforeEach(() => {
  vi.stubEnv("LUMA_API_KEY", "key");
  vi.stubEnv("FIXTURE_NOW", "2027-01-04T19:02:00.000Z");
  vi.spyOn(console, "error").mockImplementation(() => {});
  server.use(http.post("https://public-api.luma.com/v1/events/guests/add", () => HttpResponse.json({})));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describeWithDatabase("deciding a bed", () => {
  useTestDatabase();

  it("approves a bed: keeps it, emails them their link to the nights form, logs it, and starts whoever decided watching", async () => {
    const sent = await notifications();
    await saveStaffAccount(JO, ["supporters"], "test");
    await saveStaffAccount(SAM, ["supporters"], "test");
    const id = await pausecon();
    const jane = await signs("Jane Smith", "jane@example.com", true);
    sent.length = 0;
    expect(await decideBed(SLUG, jane, "approved", SAM)).toEqual({ ok: true });
    const kept = await bedOf(jane);
    expect(kept).toEqual({ bed: "approved", by: SAM, decided: true, link: expect.any(String) });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      From: "PauseAI UK <hello@pauseai.uk>",
      To: "jane@example.com",
      Subject: emails.bedApproved.subject("PauseCon"),
    });
    // The link in the email carries the token whose hash is kept, and nothing else of hers.
    const link = /https:\/\/pauseai\.uk\/pausecon-london-2027\/nights\/([\w-]+)/.exec(sent[0].TextBody)!;
    expect(sent[0].TextBody).toBe(
      emails.bedApproved.body({ name: "Jane Smith", conference: "PauseCon", link: link[0] }),
    );
    expect(hashOf(link[1])).toBe(kept.link);
    expect(nightsPath(SLUG, link[1])).toBe(new URL(link[0]).pathname);
    const [logged] = await query("SELECT actor, action, details FROM audit_log ORDER BY id DESC LIMIT 1");
    expect(logged).toEqual({
      actor: SAM,
      action: "decide conference bed",
      details: { slug: SLUG, signup: jane, decision: "approved" },
    });
    expect((await watchersOf({ conference: id })).map((watcher) => [watcher.email, watcher.why])).toEqual([
      [JO, "created"],
      [SAM, "decided"],
    ]);
    // Decided already: gone.
    expect(await decideBed(SLUG, jane, "declined", SAM)).toEqual({ ok: false, reason: "gone" });
  });

  it("declines a bed, with no link, and emails them so", async () => {
    const sent = await notifications();
    await pausecon();
    const tom = await signs("Tom Brown", "tom@example.com", true);
    sent.length = 0;
    expect(await decideBed(SLUG, tom, "declined", SAM)).toEqual({ ok: true });
    expect(await bedOf(tom)).toEqual({ bed: "declined", by: SAM, decided: true, link: null });
    expect(sent).toEqual([
      expect.objectContaining({
        To: "tom@example.com",
        Subject: emails.bedDeclined.subject("PauseCon"),
        TextBody: emails.bedDeclined.body({ name: "Tom Brown", conference: "PauseCon" }),
      }),
    ]);
  });

  it("refuses a bed nobody asked for, and one of another conference", async () => {
    await notifications();
    await pausecon();
    const ali = await signs("Ali Khan", "ali@example.com", false);
    const kim = await signs("Kim Lee", "kim@example.com", true);
    expect(await decideBed(SLUG, ali, "approved", SAM)).toEqual({ ok: false, reason: "gone" });
    expect(await decideBed("other", kim, "declined", SAM)).toEqual({ ok: false, reason: "gone" });
    expect(await bedOf(kim)).toMatchObject({ bed: "waiting", decided: false });
  });

  it("refuses to approve a bed at a conference with no nights form, as its email's link would lead nowhere, but declines it", async () => {
    const sent = await notifications();
    await pausecon(NO_FORM);
    const kim = await signs("Kim Lee", "kim@example.com", true, NO_FORM);
    sent.length = 0;
    expect(await decideBed(NO_FORM, kim, "approved", SAM)).toEqual({ ok: false, reason: "no-form" });
    expect(await bedOf(kim)).toMatchObject({ bed: "waiting", decided: false });
    expect(sent).toEqual([]);
    expect(await decideBed(NO_FORM, kim, "declined", SAM)).toEqual({ ok: true });
  });

  it("opens the nights form only for an approved bed, by its link, at its own conference", async () => {
    const sent = await notifications();
    await pausecon();
    const jane = await signs("Jane Smith", "jane@example.com", true);
    await decideBed(SLUG, jane, "approved", SAM);
    const token = /nights\/([\w-]+)/.exec(sent[sent.length - 1].TextBody)![1];
    expect(await nightsLinkOf(SLUG, token)).toEqual({
      signup: jane,
      name: "Jane Smith",
      offered: ["2027-02-26", "2027-02-27"],
      sent: false,
    });
    expect(await nightsLinkOf("other", token)).toBeUndefined();
    expect(await keepNights("other", token, ["2027-02-26"], [])).toEqual({ ok: false, reason: "gone" });
    // A bed declined after all closes its link.
    await query("UPDATE conference_signups SET bed = 'declined' WHERE id = $1", [jane]);
    expect(await nightsLinkOf(SLUG, token)).toBeUndefined();
  });

  it("gives a sign-up the same link each time in a fixture build, so the storyboard's are the same each run", async () => {
    await notifications();
    await pausecon();
    const jane = await signs("Jane Smith", "jane@example.com", true);
    vi.stubEnv("DATA_FIXTURES", "1");
    expect(await decideBed(SLUG, jane, "approved", SAM)).toEqual({ ok: true });
    const token = createHash("sha256").update(`nights ${jane}`).digest().subarray(0, 18).toString("base64url");
    expect((await bedOf(jane)).link).toBe(hashOf(token));
  });
});

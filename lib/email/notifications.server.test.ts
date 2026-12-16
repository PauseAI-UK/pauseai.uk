import { afterEach, expect, it, vi } from "vitest";
import { addStaff, connectTestGmail, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { notifications } from "@/tests/notifications";
import { query } from "@/lib/server/db.server";
import { emailNotification, staffLink } from "./notifications.server";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { recordProblem } from "./email.server";

afterEach(() => vi.unstubAllEnvs());

it("links to the site where the build knows its address, and gives the path where it can't", () => {
  vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
  expect(staffLink("/staff/supporters/campaigns/letters", undefined)).toBe(
    "https://pauseai.uk/staff/supporters/campaigns/letters",
  );
  vi.stubEnv("SITE_ORIGIN", "");
  vi.stubEnv("DEPLOY_CONTEXT", "local");
  expect(staffLink("/staff/supporters/campaigns/letters", undefined)).toBe("/staff/supporters/campaigns/letters");
});

describeWithDatabase("emailNotification", () => {
  useTestDatabase();

  it("emails the staff it goes to, each by the name their Gmail sends as, if any, logged as a staff alert", async () => {
    const sent = await notifications();
    await addStaff("jo@pauseai.uk");
    await addStaff("sam@pauseai.uk");
    await connectTestGmail("jo@pauseai.uk");
    await query("UPDATE gmail_connections SET name = 'Jo Bloggs' WHERE email = 'jo@pauseai.uk'");
    const message = { subject: "Subject", text: "Body", html: "<p>Body</p>" };
    expect(await emailNotification(message, ["jo@pauseai.uk", "sam@pauseai.uk"])).toBe(true);
    // A reply goes to them all, not noreply.
    expect(sent).toEqual([
      expect.objectContaining({
        To: `"Jo Bloggs" <jo@pauseai.uk>, sam@pauseai.uk`,
        ReplyTo: `"Jo Bloggs" <jo@pauseai.uk>, sam@pauseai.uk`,
        Subject: "Subject",
        TextBody: "Body",
        // Its own HTML, its links as written.
        HtmlBody: "<p>Body</p>",
        TrackLinks: "None",
      }),
    ]);
    expect(sent[0].Cc).toBeUndefined();
    expect(await query("SELECT purpose, letter_id FROM email_sends")).toEqual([
      expect.objectContaining({ purpose: "staff-alert", letter_id: null }),
    ]);
  });

  it("says one didn't go, whatever became of it, so it's sent again: to a blocked address, refused, or broken off", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "server-token");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const message = { subject: "Subject", text: "Body", html: "<p>Body</p>" };
    const postmark = (answer: () => Response) => server.use(http.post("https://api.postmarkapp.com/email", answer));
    // Postmark refusing the email itself, then being down, then the send breaking off with no answer.
    postmark(() => HttpResponse.json({ ErrorCode: 300, Message: "Invalid" }, { status: 422 }));
    expect(await emailNotification(message, ["jo@pauseai.uk"])).toBe(false);
    postmark(() => new HttpResponse("Down", { status: 503 }));
    expect(await emailNotification(message, ["jo@pauseai.uk"])).toBe(false);
    postmark(() => HttpResponse.error());
    expect(await emailNotification(message, ["jo@pauseai.uk"])).toBe(false);
    await recordProblem({ address: "jo@pauseai.uk", messageId: null, kind: "hard", reason: "No", canReset: true });
    expect(await emailNotification(message, ["jo@pauseai.uk"])).toBe(false);
    expect(await query("SELECT outcome FROM email_sends ORDER BY id")).toEqual(
      ["failed", "failed", "failed", "refused"].map((outcome) => ({ outcome })),
    );
    vi.restoreAllMocks();
  });
});

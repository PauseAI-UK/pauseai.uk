import { afterEach, expect, it, vi } from "vitest";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { notifications } from "@/tests/notifications";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { query } from "@/lib/server/db.server";
import { emailNotification, staffLink } from "./notifications.server";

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
    await saveStaffAccount("jo@pauseai.uk", [], "test");
    await saveStaffAccount("sam@pauseai.uk", [], "test");
    await query("UPDATE staff_accounts SET gmail_name = 'Jo Bloggs' WHERE email = 'jo@pauseai.uk'");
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
});

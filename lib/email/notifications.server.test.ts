import { afterEach, expect, it, vi } from "vitest";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { NOTIFICATIONS, notifications, toNotifications } from "@/tests/notifications";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { query } from "@/lib/server/db.server";
import { alertStaffOfRun, notifyStaff, staffLink } from "./notifications.server";

afterEach(() => vi.unstubAllEnvs());

it("links to the site where the build knows its address, and gives the path where it can't", () => {
  vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
  expect(staffLink("/staff/letters", undefined)).toBe("https://pauseai.uk/staff/letters");
  vi.stubEnv("SITE_ORIGIN", "");
  vi.stubEnv("DEPLOY_CONTEXT", "local");
  expect(staffLink("/staff/letters", undefined)).toBe("/staff/letters");
});

describeWithDatabase("notifyStaff", () => {
  useTestDatabase();

  it("emails the notification inbox, logged as a staff alert, and nothing where it isn't set", async () => {
    const sent = notifications();
    expect(await notifyStaff("Subject", "Body")).toBe(true);
    // A reply goes to the inbox, not noreply.
    expect(sent).toEqual([
      expect.objectContaining({
        To: toNotifications(),
        ReplyTo: toNotifications(),
        Subject: "Subject",
        TextBody: "Body",
      }),
    ]);
    expect(await query("SELECT purpose, address, letter_id FROM email_sends")).toEqual([
      { purpose: "staff-alert", address: NOTIFICATIONS, letter_id: null },
    ]);
    vi.stubEnv("NOTIFICATION_INBOX", "");
    expect(await notifyStaff("Subject", "Body")).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it("emails that a job's run went wrong, with the link to its page", async () => {
    const sent = notifications();
    await alertStaffOfRun({
      subject: "Subject",
      path: "/staff/scheduled-jobs/luma",
      body: (link) => `Its runs: ${link}`,
    });
    expect(sent).toEqual([
      expect.objectContaining({
        To: toNotifications(),
        Subject: "Subject",
        TextBody: "Its runs: https://pauseai.uk/staff/scheduled-jobs/luma",
      }),
    ]);
  });

  it("copies the staff it's about, each by the name their Gmail sends as, if any", async () => {
    const sent = notifications();
    await saveStaffAccount("jo@pauseai.uk", [], "test");
    await saveStaffAccount("sam@pauseai.uk", [], "test");
    await query("UPDATE staff_accounts SET gmail_name = 'Jo Bloggs' WHERE email = 'jo@pauseai.uk'");
    await notifyStaff("Subject", "Body", null, "staff-alert", ["jo@pauseai.uk", "sam@pauseai.uk"]);
    // A reply goes to them all.
    expect(sent).toEqual([
      expect.objectContaining({
        To: toNotifications(),
        Cc: `"Jo Bloggs" <jo@pauseai.uk>, sam@pauseai.uk`,
        ReplyTo: `${toNotifications()}, "Jo Bloggs" <jo@pauseai.uk>, sam@pauseai.uk`,
      }),
    ]);
  });
});

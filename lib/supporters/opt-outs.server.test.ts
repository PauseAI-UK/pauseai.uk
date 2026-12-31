import { afterEach, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import { addEmailSends, addRow, describeWithDatabase, importFromLuma, useTestDatabase } from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { recordProblem, type DeliveryProblem } from "@/lib/email/email.server";
import {
  lumaCalendarAnswers,
  normaliseAddress,
  optOutOnComplaint,
  recordOptOut,
  recordResubscribe,
  recordStaffOptOut,
} from "./opt-outs.server";

const AT = new Date("2026-10-20T10:00:00Z");
const LATER = new Date("2026-10-21T10:00:00Z");

const jane = (sourceRef = "msg_1", address = "Jane@Example.com ") => ({
  address,
  list: "events" as const,
  source: "luma-webhook" as const,
  sourceRef,
  unsubscribedAt: AT,
});

/**
 * Luma accounts, imported from the calendar: each by its address, a contact
 * of the calendar since `since`, or with none, only a guest of an event.
 */
async function luma(people: [email: string, since: Date | null][]) {
  const user = (email: string) => `usr-${email.split("@")[0]}`;
  vi.stubEnv("LUMA_API_KEY", "key");
  await importFromLuma({
    events: [
      lumaEvent("evt-1", "E", "2026-10-01T18:00:00Z", null, {
        guests: people.flatMap(([email, since]) =>
          since ? [] : [lumaGuest("evt-1", { name: email, email, user: user(email) }, "2026-09-30T00:00:00Z")],
        ),
      }),
    ],
    contacts: people.flatMap(([email, since]) =>
      since ? [{ id: user(email), user_id: user(email), email, name: email, created_at: since.toISOString() }] : [],
    ),
  });
}

const rows = () =>
  query<{ address: string; source_ref: string; resubscribed_at: Date | null }>(
    "SELECT address, source_ref, resubscribed_at FROM opt_outs ORDER BY id",
  );

it("trims and lowercases an address", () => {
  expect(normaliseAddress(" Jane@Example.COM ")).toBe("jane@example.com");
});

describeWithDatabase("opt-outs", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  it("records an opt-out once per source reference, with the address lowercased", async () => {
    expect(await recordOptOut(jane())).toBe(true);
    expect(await recordOptOut(jane())).toBe(false);
    expect(await rows()).toEqual([{ address: "jane@example.com", source_ref: "msg_1", resubscribed_at: null }]);
  });

  it("records a staff member's opt-out once, logging only the one that was new", async () => {
    const choice = { address: "Jane@Example.com", way: "email" as const, list: "newsletter" as const };
    expect(await recordStaffOptOut(choice, "jo@pauseai.uk", { how: "At the stall" })).toBe(true);
    expect(await recordStaffOptOut(choice, "jo@pauseai.uk", { how: "Again" })).toBe(false);
    expect(await query("SELECT count(*)::int AS n FROM audit_log WHERE action = 'record opt-out'")).toEqual([{ n: 1 }]);
  });

  it("keeps one open opt-out per address and list, whatever told us", async () => {
    expect(await recordOptOut(jane("msg_1"))).toBe(true);
    expect(await recordOptOut(jane("msg_2"))).toBe(false);
    expect(await rows()).toHaveLength(1);
  });

  it("opens a new opt-out in place of an open one a yes has outlasted, so the no said again holds", async () => {
    const updates = (sourceRef: string, unsubscribedAt: Date) => ({
      address: "jane@example.com",
      list: "newsletter" as const,
      source: "link" as const,
      sourceRef,
      unsubscribedAt,
    });
    const events = async () =>
      (await query<{ send: string }>("SELECT send FROM contact_permission('events', 'email', 'jane@example.com')"))[0]
        .send;
    // She unsubscribed from Updates, then followed our Luma calendar: the later yes puts her on Updates inc. Luma.
    expect(await recordOptOut(updates("first", AT))).toBe(true);
    await luma([["jane@example.com", LATER]]);
    expect(await events()).toBe("yes");
    // A no dated before her yes changes nothing, as it would lose to it too.
    expect(await recordOptOut(updates("early", new Date("2026-10-20T12:00:00Z")))).toBe(false);
    // Unsubscribing again, from one of those emails, is a new opt-out: the old one ends as the new one starts.
    const AGAIN = new Date("2026-10-22T10:00:00Z");
    expect(await recordOptOut(updates("again", AGAIN))).toBe(true);
    expect(await events()).toBe("no");
    expect(await rows()).toEqual([
      { address: "jane@example.com", source_ref: "first", resubscribed_at: AGAIN },
      { address: "jane@example.com", source_ref: "again", resubscribed_at: null },
    ]);
    // Now it holds, a third is no news.
    expect(await recordOptOut(updates("third", new Date("2026-10-23T10:00:00Z")))).toBe(false);
    expect(await rows()).toHaveLength(2);
  });

  it("closes the open opt-out when the address subscribes again, and a new opt-out opens another", async () => {
    expect(await recordResubscribe("jane@example.com", "events", LATER)).toBe(false);
    await recordOptOut(jane("msg_1"));
    expect(await recordResubscribe("Jane@example.com", "events", LATER)).toBe(true);
    expect(await recordResubscribe("jane@example.com", "events", LATER)).toBe(false);
    expect(await recordOptOut(jane("msg_2"))).toBe(true);
    expect(await rows()).toEqual([
      { address: "jane@example.com", source_ref: "msg_1", resubscribed_at: LATER },
      { address: "jane@example.com", source_ref: "msg_2", resubscribed_at: null },
    ]);
  });
});

describeWithDatabase("lumaCalendarAnswers", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  it("says whether each address that joined our Luma calendar is on it, since when, or what took it off", async () => {
    const SINCE = new Date("2026-09-01T09:00:00Z");
    await luma([
      ["on@example.com", SINCE],
      ["off@example.com", SINCE],
      ["bulk@example.com", SINCE],
      ["guest@example.com", null],
    ]);
    // Unsubscribed in Luma, then told staff too: the latest is what's said. Every bulk email by our link takes an
    // address off; an opt-out of the newsletter doesn't.
    await recordOptOut({ ...jane("w1", "off@example.com"), unsubscribedAt: AT });
    await query("UPDATE opt_outs SET resubscribed_at = $1", [LATER]);
    await recordStaffOptOut({ address: "off@example.com", way: "email", list: "events" }, "jo@pauseai.uk", {
      how: "Phoned",
    });
    await recordOptOut({ ...jane("l1", "bulk@example.com"), list: "bulk", source: "link" });
    await recordOptOut({ ...jane("n1", "on@example.com"), list: "newsletter", source: "link" });
    const answers = await lumaCalendarAnswers([
      "bulk@example.com",
      "off@example.com",
      "guest@example.com",
      "never@example.com",
      "on@example.com",
    ]);
    // In the order asked, none for a guest who never joined the calendar, nor an address Luma never had.
    expect(answers.map((a) => [a.address, a.send, a.reason, a.source])).toEqual([
      ["bulk@example.com", "no", "no-bulk-email", "link"],
      ["off@example.com", "no", "unsubscribed", "staff"],
      ["on@example.com", "yes", "following", "luma"],
    ]);
    expect(answers[2]).toMatchObject({ topic: "events", way: "email", channel: "email", at: SINCE });
    expect(answers[0].at).toEqual(AT);
  });

  it("says an address is off the calendar for anything that stops every bulk email to it, whoever set it", async () => {
    const SINCE = new Date("2026-09-01T09:00:00Z");
    const addresses = ["nbe@example.com", "dne@example.com", "spam@example.com", "check@example.com"];
    await luma(addresses.map((address) => [address, SINCE]));
    // "No bulk emails" and "Do not email" ticked in CiviCRM, a spam complaint, and CiviCRM's check before a broadcast.
    await addRow("civicrm_contacts", {
      contact_id: 1,
      email: "nbe@example.com",
      no_bulk_email: true,
      no_bulk_email_since: AT,
    });
    await addRow("civicrm_contacts", {
      contact_id: 2,
      email: "dne@example.com",
      do_not_email: true,
      do_not_email_since: LATER,
    });
    await recordOptOut({ ...jane("c1", "spam@example.com"), list: "bulk", source: "postmark-complaint" });
    await recordOptOut({ ...jane("k1", "check@example.com"), list: "all", source: "civicrm-check" });
    const answers = await lumaCalendarAnswers(addresses);
    expect(answers.map((a) => [a.address, a.send, a.reason, a.source, a.at])).toEqual([
      ["nbe@example.com", "no", "no-bulk-email", "civicrm", AT],
      ["dne@example.com", "no", "do-not-email", "civicrm", LATER],
      ["spam@example.com", "no", "no-bulk-email", "postmark-complaint", AT],
      ["check@example.com", "no", "do-not-email", "civicrm-check", AT],
    ]);
  });

  it("says what stopped it, not Luma's word that they've gone, which follows once we take them off", async () => {
    const SINCE = new Date("2026-09-01T09:00:00Z");
    await luma([
      ["jane@example.com", SINCE],
      ["sam@example.com", SINCE],
    ]);
    await recordOptOut({ ...jane("p1"), list: "bulk", source: "preferences" });
    // The next pass over the calendar's contacts no longer lists either; Sam left by himself.
    for (const [ref, address] of [
      ["g1", "jane@example.com"],
      ["g2", "sam@example.com"],
    ]) {
      await recordOptOut({ ...jane(ref, address), source: "luma-contacts", unsubscribedAt: LATER });
    }
    const answers = await lumaCalendarAnswers(["jane@example.com", "sam@example.com"]);
    expect(answers.map((a) => [a.address, a.send, a.reason, a.source, a.at])).toEqual([
      ["jane@example.com", "no", "no-bulk-email", "preferences", AT],
      ["sam@example.com", "no", "unsubscribed", "luma-contacts", LATER],
    ]);
  });
});

/** A spam complaint about an email to Jo. */
const COMPLAINT: DeliveryProblem = {
  address: "Jo@Example.org",
  messageId: "msg-1",
  kind: "complaint",
  reason: "Spam",
  canReset: false,
};

describeWithDatabase("optOutOnComplaint", () => {
  useTestDatabase();

  it("opts a complaint's address out of every bulk email, from the copy of a broadcast it names, for CiviCRM", async () => {
    const { id: mailing } = await addRow("mailings", {
      title: "",
      topic: "newsletter",
      filter: {},
      body: {},
      created_by: "staff@pauseai.uk",
    });
    const { id: copy } = await addRow("broadcast_messages", { mailing_id: mailing });
    await addEmailSends({ purpose: "broadcast", outcome: "sent", message_id: "pm-1", broadcast_message_id: copy });
    await recordProblem({ ...COMPLAINT, messageId: "pm-1" }, optOutOnComplaint);
    await recordProblem({ ...COMPLAINT, address: "sam@example.org", messageId: null }, optOutOnComplaint);
    expect(await query("SELECT address, list, source, message_id::int AS copy FROM opt_outs ORDER BY id")).toEqual([
      { address: "jo@example.org", list: "bulk", source: "postmark-complaint", copy },
      { address: "sam@example.org", list: "bulk", source: "postmark-complaint", copy: null },
    ]);
    expect(await query("SELECT email, change FROM civicrm_updates ORDER BY id")).toEqual([
      { email: "jo@example.org", change: "no_bulk_email" },
      { email: "sam@example.org", change: "no_bulk_email" },
    ]);
  });
});

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { ADMIN, addAdmin, toStaff } from "@/tests/notifications";
import { addRow, addTestLetter, addTestMp, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query, queryAsOwner } from "@/lib/server/db.server";
import { watch } from "@/lib/email/watchers.server";
import { handleDeliveryProblem, unblock } from "./delivery-problems.server";
import type { DeliveryProblem, Purpose } from "@/lib/email/email.server";
import { emailCopy } from "@/lib/email/copy";

/** Postmark's webhook call, which on Netlify arrives on the netlify.app host. */
const REQUEST = new Request("https://main--pauseaiuk.netlify.app/api/postmark/bounce", { method: "POST" });
const BOUNCE: DeliveryProblem = {
  address: "test-mp@parliament.example",
  messageId: "msg-1",
  kind: "hard",
  reason: "Unknown user",
  canReset: true,
  details: { type: "HardBounce" },
};

type Sent = { To: string; Subject: string; TextBody: string };

beforeEach(() => {
  vi.stubEnv("POSTMARK_SERVER_TOKEN", "server-token");
  vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
});
afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("handleDeliveryProblem", () => {
  useTestDatabase();
  // Who a notification goes to where nobody deals with its category.
  beforeEach(addAdmin);

  /** Records each email sent through Postmark. */
  function postmark() {
    const sent: Sent[] = [];
    server.use(
      http.post("https://api.postmarkapp.com/email", async ({ request }) => {
        sent.push((await request.json()) as Sent);
        return HttpResponse.json({ ErrorCode: 0, MessageID: `alert-${sent.length}` });
      }),
    );
    return sent;
  }

  /** A sent letter to the test MP, its email logged as msg-1, or an email of another purpose. */
  async function sentEmail(purpose: Purpose = "letter"): Promise<number> {
    const mp = await addTestMp();
    const id = await addTestLetter({ politicianId: mp, senderName: "Jane", senderEmail: "jane@example.com" });
    await addRow("email_sends", {
      purpose,
      letter_id: purpose === "letter" ? id : null,
      address: "test-mp@parliament.example",
      message_id: "msg-1",
    });
    return id;
  }

  const letter = async () => (await query<{ status: string }>("SELECT status FROM letters"))[0].status;
  const events = () => query("SELECT status, details FROM letter_events");

  it("marks a mailing's letter that bounced, and tells staff of the MP's address", async () => {
    const mp = await addTestMp();
    const { id } = await addRow("letters", { kind: "pauseai", notable_person_id: mp });
    await addRow("email_sends", {
      letter_id: id,
      address: "test-mp@parliament.example",
      message_id: "msg-1",
      backend: "gmail",
      sender: "jo@pauseai.uk",
    });
    const sent = postmark();
    await handleDeliveryProblem(BOUNCE, REQUEST);
    expect(await letter()).toBe("bounced");
    expect(await events()).toMatchObject([{ status: "bounced" }]);
    expect(sent).toMatchObject([{ Subject: emailCopy.addressBlocked.title("Testy McTestface MP") }]);
  });

  it.each(["office-notice", null] as const)(
    "emails staff of a politician's address blocked by an email of purpose %s, with the bounce in Gmail if it was read from a mailbox",
    async (purpose) => {
      if (purpose) await sentEmail(purpose);
      else await addTestMp();
      const sent = postmark();
      // Read from a Gmail mailbox, or, from Gmail but its mailbox not known, as Postmark's are.
      const gmail = purpose
        ? { gmailMessageId: "g1", gmailAccount: "jo@pauseai.uk", details: { account: "jo@pauseai.uk" } }
        : { gmailMessageId: "g1" };
      await handleDeliveryProblem(
        { ...BOUNCE, ...gmail, address: `"Test" <${BOUNCE.address.toUpperCase()}>` },
        REQUEST,
      );
      const words = emailCopy.addressBlocked;
      expect(sent).toMatchObject([{ Subject: words.title("Testy McTestface MP") }]);
      expect(sent[0].TextBody).toContain(words.said("Unknown user"));
      expect(sent[0].TextBody.includes("mail.google.com")).toBe(!!purpose);
    },
  );

  it("marks a copy of a broadcast that bounced failed, notes a complaint, and notes a soft bounce, changing nothing", async () => {
    postmark();
    const { id: mailing } = await addRow("mailings", {
      title: "",
      topic: "newsletter",
      filter: {},
      body: {},
      created_by: "staff@pauseai.uk",
    });
    for (const n of [1, 2, 3]) {
      await addRow("broadcast_messages", { mailing_id: mailing, provider_message_id: `pm-${n}` });
      await addRow("email_sends", { purpose: "broadcast", address: `p${n}@example.com`, message_id: `pm-${n}` });
    }
    const problem = { messageId: "", reason: "Nope", canReset: true };
    await handleDeliveryProblem({ ...problem, address: "p1@example.com", messageId: "pm-1", kind: "hard" });
    await handleDeliveryProblem({ ...problem, address: "p2@example.com", messageId: "pm-2", kind: "complaint" });
    await handleDeliveryProblem({ ...problem, address: "p3@example.com", messageId: "pm-3", kind: "soft" });
    expect(await query("SELECT provider_message_id AS id, status FROM broadcast_messages ORDER BY id")).toEqual([
      { id: "pm-1", status: "failed" },
      { id: "pm-2", status: "sent" },
      { id: "pm-3", status: "sent" },
    ]);
    expect(await query("SELECT kind, details FROM broadcast_message_events ORDER BY id")).toEqual([
      { kind: "bounced", details: { reason: "Nope" } },
      { kind: "opted-out", details: { reason: "Nope" } },
      { kind: "soft-bounced", details: { reason: "Nope" } },
    ]);
  });

  it("says nothing of an address blocked that isn't a politician's in office", async () => {
    await sentEmail("forwarded-reply");
    const sent = postmark();
    await handleDeliveryProblem({ ...BOUNCE, address: "someone@example.org" }, REQUEST);
    await query("UPDATE notable_people SET status = 'left_office'");
    await handleDeliveryProblem(BOUNCE, REQUEST);
    expect(sent).toEqual([]);
  });

  it("marks a letter that hard-bounced, blocks the address, and emails staff and its campaign's watchers a link to the blocked addresses", async () => {
    const id = await sentEmail();
    await addRow("staff_accounts", { email: "jo@pauseai.uk", permissions: ["politicians"] });
    const [{ campaign }] = await query<{ campaign: string }>(
      "SELECT campaign FROM letters_from_supporters WHERE id = $1",
      [id],
    );
    await watch({ campaign }, "jo@pauseai.uk", "created");
    const sent = postmark();
    await handleDeliveryProblem(BOUNCE, REQUEST);
    expect(await letter()).toBe("bounced");
    expect(await events()).toEqual([
      {
        status: "bounced",
        details: { type: "HardBounce", reason: "Unknown user", email: "test-mp@parliament.example" },
      },
    ]);
    expect(await query("SELECT address FROM email_blocks")).toEqual([{ address: "test-mp@parliament.example" }]);
    expect(sent).toEqual([
      expect.objectContaining({
        To: toStaff(ADMIN, "jo@pauseai.uk"),
        Subject: emailCopy.addressBlocked.title("Testy McTestface MP"),
        TextBody: expect.stringContaining(emailCopy.addressBlocked.address("test-mp@parliament.example")),
      }),
    ]);
    expect(await query("SELECT purpose FROM email_sends ORDER BY id")).toEqual([
      { purpose: "letter" },
      { purpose: "staff-alert" },
    ]);
  });

  it("blocks the sender's own address when their copy bounces, but leaves the letter alone and tells nobody", async () => {
    await sentEmail();
    const sent = postmark();
    await handleDeliveryProblem({ ...BOUNCE, address: "Jane@Example.com" }, REQUEST);
    expect(await letter()).toBe("sent");
    expect(await events()).toEqual([]);
    expect(await query("SELECT address FROM email_blocks")).toEqual([{ address: "jane@example.com" }]);
    expect(sent).toEqual([]);
  });

  it("marks a spam complaint, and tells staff", async () => {
    await sentEmail();
    const sent = postmark();
    await handleDeliveryProblem({ ...BOUNCE, kind: "complaint" }, REQUEST);
    expect(await letter()).toBe("spam_complaint");
    expect(sent).toHaveLength(1);
  });

  it("takes an address that marked an email as spam off our Luma calendar, and no other bounce's", async () => {
    postmark();
    const removed: unknown[] = [];
    server.use(
      http.post("https://public-api.luma.com/v1/calendars/contacts/remove", async ({ request }) => {
        removed.push(await request.json());
        return HttpResponse.json({});
      }),
    );
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    vi.stubEnv("LUMA_API_KEY", "k");
    await handleDeliveryProblem({ ...BOUNCE, address: "Sam <Sam@Example.com>" }, REQUEST);
    expect(removed).toEqual([]);
    await handleDeliveryProblem({ ...BOUNCE, address: "Jane <Jane@Example.com>", kind: "complaint" }, REQUEST);
    expect(removed).toEqual([{ email: "jane@example.com" }]);
  });

  it("marks a soft bounce, without blocking the address or telling staff", async () => {
    await sentEmail();
    const sent = postmark();
    await handleDeliveryProblem({ ...BOUNCE, kind: "soft", details: undefined }, REQUEST);
    expect(await letter()).toBe("bounced");
    expect(await events()).toMatchObject([{ details: { reason: "Unknown user" } }]);
    expect(await query("SELECT address FROM email_blocks")).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("leaves letters alone for other emails, ones we didn't send, and a letter since deleted", async () => {
    postmark();
    for (const purpose of ["forwarded-reply", "staff-login", "staff-alert"] as const) {
      await queryAsOwner("TRUNCATE letters, email_sends, politicians RESTART IDENTITY CASCADE");
      await sentEmail(purpose);
      await handleDeliveryProblem(BOUNCE, REQUEST);
      expect(await letter()).toBe("sent");
    }
    await handleDeliveryProblem({ ...BOUNCE, messageId: null }, REQUEST);
    await handleDeliveryProblem({ ...BOUNCE, messageId: "unknown" }, REQUEST);
    expect(await letter()).toBe("sent");

    await queryAsOwner("TRUNCATE letters, email_sends, politicians RESTART IDENTITY CASCADE");
    const id = await sentEmail();
    await query("DELETE FROM letters WHERE id = $1", [id]);
    await handleDeliveryProblem(BOUNCE, REQUEST);
    expect(await query("SELECT * FROM letter_events")).toEqual([]);
    // Every problem is still recorded.
    expect(await query("SELECT count(*)::int AS n FROM email_problems")).toEqual([{ n: 6 }]);
  });
});

describeWithDatabase("unblock", () => {
  useTestDatabase();
  // Who a notification goes to where nobody deals with its category.
  beforeEach(addAdmin);

  it("sends nothing again for an address it didn't unblock", async () => {
    expect(await unblock("nobody@example.org", "samuel.whitlock@pauseai.uk", "Fixed")).toBe(false);
    expect(await query("SELECT * FROM email_sends")).toEqual([]);
  });

  it("forgets that WhatsApp couldn't reach a number, so the next text tries it", async () => {
    await addRow("whatsapp_unreachable", { number: "+447700900001" });
    expect(await unblock("+447700900001", "samuel.whitlock@pauseai.uk", "On WhatsApp now")).toBe(true);
    expect(await query("SELECT * FROM whatsapp_unreachable")).toEqual([]);
  });
});

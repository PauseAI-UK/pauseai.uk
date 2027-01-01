import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import {
  addEmailSends,
  addRow,
  addTestLetter,
  addTestMp,
  describeWithDatabase,
  useTestDatabase,
} from "@/tests/database";
import { webhookRequest } from "@/tests/postmark-webhooks";
import { POST } from "./route";
import { serverProblems } from "@/lib/server/copy";

beforeEach(() => {
  vi.stubEnv("POSTMARK_WEBHOOK_USER", "postmark");
  vi.stubEnv("POSTMARK_WEBHOOK_PASSWORD", "hunter2");
});
afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("POST /api/postmark/bounce", () => {
  useTestDatabase();

  // Postmark's bounce webhook payload, trimmed to what we read.
  const bounce = {
    RecordType: "Bounce",
    ID: 1,
    Type: "HardBounce",
    MessageID: "msg-1",
    Description: "The server was unable to deliver your message",
    Email: "test-mp@parliament.example",
    Inactive: true,
    CanActivate: true,
  };

  it("records a bounce on the letter, and blocks the address", async () => {
    const mp = await addTestMp();
    const id = await addTestLetter({ politicianId: mp, senderName: "Jane", senderEmail: "jane@example.com" });
    await addEmailSends({
      purpose: "letter",
      letter_id: id,
      address: "test-mp@parliament.example",
      message_id: "msg-1",
    });
    const res = await POST(webhookRequest("/api/postmark/bounce", bounce));
    expect(await res.json()).toEqual({ recorded: true });
    expect(await query("SELECT status FROM letters")).toEqual([{ status: "bounced" }]);
    expect(await query("SELECT address FROM email_blocks")).toEqual([{ address: "test-mp@parliament.example" }]);
  });

  it("keeps an email delivered on its send, once, and marks a broadcast's copy delivered, from the delivery webhook", async () => {
    const { id: mailing } = await addRow("mailings", {
      title: "",
      topic: "newsletter",
      filter: {},
      body: {},
      created_by: "staff@pauseai.uk",
    });
    const { id: copy } = await addRow("broadcast_messages", { mailing_id: mailing });
    await addEmailSends(
      { purpose: "broadcast", message_id: "pm-1", broadcast_message_id: copy },
      { purpose: "staff-alert", message_id: "pm-2" },
    );
    const delivered = { RecordType: "Delivery", MessageID: "pm-1", DeliveredAt: "2026-11-02T10:00:00Z" };
    expect(await (await POST(webhookRequest("/api/postmark/bounce", delivered))).json()).toEqual({ recorded: true });
    await POST(webhookRequest("/api/postmark/bounce", { ...delivered, DeliveredAt: "not a time" }));
    // Any other email's delivery is kept on its send, with now for a time that isn't one; one we have no send of, nowhere.
    await POST(webhookRequest("/api/postmark/bounce", { ...delivered, MessageID: "pm-2", DeliveredAt: "not a time" }));
    await POST(webhookRequest("/api/postmark/bounce", { ...delivered, MessageID: "pm-unknown" }));
    expect(await query("SELECT status FROM broadcast_messages")).toEqual([{ status: "delivered" }]);
    expect(
      await query(
        "SELECT s.message_id AS id, e.kind, e.at = '2026-11-02T10:00:00Z' AS given FROM send_events e JOIN sends s ON s.id = e.send_id ORDER BY e.id",
      ),
    ).toEqual([
      { id: "pm-1", kind: "delivered", given: true },
      { id: "pm-2", kind: "delivered", given: false },
    ]);
  });

  it("records a bounce for an email we didn't send, and answers 200 for anything else", async () => {
    expect(await (await POST(webhookRequest("/api/postmark/bounce", bounce))).json()).toEqual({ recorded: true });
    expect(await query("SELECT address FROM email_problems")).toEqual([{ address: "test-mp@parliament.example" }]);
    const opened = await POST(webhookRequest("/api/postmark/bounce", { ...bounce, RecordType: "Open" }));
    expect(await opened.json()).toEqual({ recorded: false });
    expect(await query("SELECT address FROM email_problems")).toHaveLength(1);
  });

  it("reports a body it can't read, and answers 200, so Postmark doesn't send it again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(webhookRequest("/api/postmark/bounce", "not json"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ recorded: false });
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      serverProblems.badBody({ from: "Postmark" }).what,
      expect.any(String),
    );
  });

  it("records a spam complaint, which blocks the address for good", async () => {
    const complaint = {
      ...bounce,
      RecordType: "SpamComplaint",
      Type: "SpamComplaint",
      MessageID: "msg-2",
      Email: "jane@example.com",
      CanActivate: false,
    };
    expect(await (await POST(webhookRequest("/api/postmark/bounce", complaint))).json()).toEqual({ recorded: true });
    expect(await query("SELECT address, kind, can_reset FROM email_problems")).toEqual([
      { address: "jane@example.com", kind: "complaint", can_reset: false },
    ]);
    expect(await query("SELECT address FROM email_blocks")).toEqual([{ address: "jane@example.com" }]);
  });

  it("records an automatic reply to our bounce address on the letter, once, without marking it bounced", async () => {
    const mp = await addTestMp();
    const id = await addTestLetter({ politicianId: mp, senderName: "Jane", senderEmail: "jane@example.com" });
    await addEmailSends({
      purpose: "letter",
      letter_id: id,
      address: "test-mp@parliament.example",
      message_id: "msg-1",
    });
    const [{ status }] = await query<{ status: string }>("SELECT status FROM letters");
    const autoReply = { ...bounce, Type: "AutoResponder", ID: 42 };
    for (let i = 0; i < 2; i++) {
      const res = await POST(webhookRequest("/api/postmark/bounce", autoReply));
      expect(await res.json()).toEqual({ recorded: true });
    }
    expect(await query("SELECT status FROM letters")).toEqual([{ status }]);
    expect(await query("SELECT status, details FROM letter_events WHERE status = 'auto_reply'")).toEqual([
      {
        status: "auto_reply",
        // It went no further: Postmark keeps only that it came.
        details: {
          from: "test-mp@parliament.example",
          bounceId: 42,
          handling: [{ outcome: "not_forwarded", reason: "bounce_address" }],
        },
      },
    ]);
    expect(await query("SELECT address FROM email_problems")).toEqual([]);
  });

  it("takes an automatic reply for no letter of ours as recorded, and records nothing", async () => {
    const res = await POST(webhookRequest("/api/postmark/bounce", { ...bounce, Type: "AutoResponder" }));
    expect(await res.json()).toEqual({ recorded: true });
    expect(await query("SELECT 1 FROM letter_events")).toEqual([]);
    expect(await query("SELECT 1 FROM email_problems")).toEqual([]);
  });

  it("throws for a bounce without what it reads, for Next to answer 500, so Postmark sends it again", async () => {
    const renamed = { ...bounce, Email: undefined, Address: bounce.Email };
    await expect(POST(webhookRequest("/api/postmark/bounce", renamed))).rejects.toThrow("Email: ");
  });

  it("refuses requests without the right credentials", async () => {
    for (const auth of [null, `Basic ${Buffer.from("postmark:wrong").toString("base64")}`]) {
      const res = await POST(webhookRequest("/api/postmark/bounce", bounce, auth));
      expect(res.status).toBe(401);
    }
  });

  it("notes a record of a type it doesn't handle, by the type, and answers 200", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const opened = await POST(webhookRequest("/api/postmark/bounce", { RecordType: "Open", MessageID: "msg-1" }));
    expect(opened.status).toBe(200);
    expect(await opened.json()).toEqual({ recorded: false });
    expect(console.info).toHaveBeenCalledWith("Postmark webhook: no handler for Open");
  });
});

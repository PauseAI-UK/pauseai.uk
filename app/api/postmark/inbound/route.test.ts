import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { query } from "@/lib/server/db.server";
import { addTestLetter, addTestMp, describeWithDatabase, useTestDatabase, withDatabaseDown } from "@/tests/database";
import { inboundEmail, webhookRequest } from "@/tests/postmark-webhooks";
import { POST } from "./route";
import { emailCopy } from "@/lib/email/copy";
import { serverProblems } from "@/lib/server/copy";

beforeEach(() => {
  vi.stubEnv("POSTMARK_WEBHOOK_USER", "postmark");
  vi.stubEnv("POSTMARK_WEBHOOK_PASSWORD", "hunter2");
  vi.stubEnv("POSTMARK_SERVER_TOKEN", "server-token");
  vi.stubEnv("POLICY_INBOX", "replies@pauseai.uk");
});
afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("POST /api/postmark/inbound", () => {
  useTestDatabase();

  const inbound = inboundEmail({
    FromFull: { Email: "test-mp@parliament.example", Name: "Testy McTestface MP" },
    ToFull: [{ Email: "jane.482913@letters.pauseai.uk", Name: "" }],
    TextBody: "Thanks.",
  });

  it("forwards a reply to a letter, and records who it came from, not its text", async () => {
    const mp = await addTestMp();
    await addTestLetter({
      politicianId: mp,
      senderName: "Jane",
      senderEmail: "jane@example.com",
      postmarkMailbox: "jane.482913",
    });
    const to: string[] = [];
    server.use(
      http.post("https://api.postmarkapp.com/email", async ({ request }) => {
        to.push(((await request.json()) as { To: string }).To);
        return HttpResponse.json({ ErrorCode: 0, MessageID: `m-${to.length}` });
      }),
    );
    expect(await (await POST(webhookRequest("/api/postmark/inbound", inbound))).json()).toEqual({ forwarded: 2 });

    expect(to).toEqual([`"${emailCopy.inboxNames.policy}" <replies@pauseai.uk>`, '"Jane" <jane@example.com>']);
    expect(await query("SELECT status, details FROM letter_events")).toEqual([
      {
        status: "replied",
        details: expect.objectContaining({
          from: "test-mp@parliament.example",
          name: "Testy McTestface MP",
          messageId: "inbound-1",
        }),
      },
    ]);
    expect(JSON.stringify(await query("SELECT * FROM letters JOIN letters_from_supporters USING (id)"))).not.toContain(
      "Thanks.",
    );
  });

  it("answers 200 to mail for no letter", async () => {
    expect(await (await POST(webhookRequest("/api/postmark/inbound", inbound))).json()).toEqual({ forwarded: 0 });
  });

  it("reports a body it can't read, and answers 200, so Postmark doesn't send it again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // Not JSON, and JSON that's no email.
    for (const body of ["not json", "null"]) {
      const res = await POST(webhookRequest("/api/postmark/inbound", body));
      expect(res.status, body).toBe(200);
      expect(await res.json()).toEqual({ forwarded: 0 });
    }
    expect(console.error).toHaveBeenCalledTimes(2);
    expect(console.error).toHaveBeenCalledWith(serverProblems.badBody({ from: "Postmark" }).what, expect.any(String));
  });

  it("throws what goes wrong as it forwards one, for Next to answer 500, so Postmark tries again", async () => {
    await expect(withDatabaseDown(() => POST(webhookRequest("/api/postmark/inbound", inbound)))).rejects.toThrow();
  });

  it("throws for an email without what it reads, for Next to answer 500, so Postmark sends it again", async () => {
    const renamed = { ...inbound, ToFull: undefined, Recipients: inbound.ToFull };
    await expect(POST(webhookRequest("/api/postmark/inbound", renamed))).rejects.toThrow("ToFull: ");
  });

  it("refuses requests without the right credentials", async () => {
    expect((await POST(webhookRequest("/api/postmark/inbound", inbound, null))).status).toBe(401);
  });
});

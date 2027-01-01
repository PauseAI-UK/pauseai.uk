import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { COPY_PROVIDERS } from "@/lib/broadcasts/providers.server";
import { addAdmin } from "@/tests/notifications";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { sql } from "@/tests/build";
import {
  addRow,
  addTestContact,
  addTestLetter,
  addTestMp,
  addTestPolitician,
  connectTestGmail,
  describeWithDatabase,
  refuseWrites,
  useTestDatabase,
  addEmailSends,
} from "@/tests/database";
import { query } from "@/lib/server/db.server";
import {
  blockOn,
  type DeliveryProblem,
  isBlocked,
  isPoliticianAddress,
  emailBlocks,
  liftBlock,
  type LiftsOwn,
  recordProblem,
  sendWith,
  sentBy,
} from "./email.server";
import { send } from "./sending.server";
import { emailCopy, emailProblems } from "./copy";
import { staffAccount } from "@/lib/problems";

const POSTMARK = "https://api.postmarkapp.com/email";
const UNSUPPRESS = "https://api.postmarkapp.com/message-streams/:stream/suppressions/delete";
const EMAIL = { From: "a@notify.pauseai.uk", To: '"Jo" <Jo@Example.org>', Subject: "S", TextBody: "T" };
/** Each provider's own lift of a block, as staff's unblocking hands it in. */
const LIFTS: LiftsOwn = (provider) => COPY_PROVIDERS[provider].unsuppress;

const BOUNCE: DeliveryProblem = {
  address: "Jo@Example.org",
  messageId: "msg-1",
  kind: "hard",
  reason: "Unknown user",
  canReset: true,
};

beforeEach(() => vi.stubEnv("POSTMARK_SERVER_TOKEN", "server-token"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const sends = () =>
  query('SELECT purpose, letter_id AS "letterId", address, outcome, message_id AS "messageId" FROM sends ORDER BY id');
const audit = () => query("SELECT actor, action, details FROM audit_log ORDER BY id");

describeWithDatabase("send", () => {
  useTestDatabase();

  it("sends the email, and logs it with what it was for", async () => {
    server.use(http.post(POSTMARK, () => HttpResponse.json({ ErrorCode: 0, MessageID: "msg-1" })));
    expect(await send(EMAIL, "staff-login")).toEqual({
      sent: true,
      id: "msg-1",
      messageId: null,
      threadId: null,
      backend: { name: "postmark" },
    });
    expect(await sends()).toEqual([
      { purpose: "staff-login", letterId: null, address: "jo@example.org", outcome: "sent", messageId: "msg-1" },
    ]);
  });

  it("refuses a blocked address without asking Postmark, and logs that", async () => {
    let asked = false;
    server.use(
      http.post(POSTMARK, () => {
        asked = true;
        return HttpResponse.json({ ErrorCode: 0, MessageID: "msg-1" });
      }),
    );
    await recordProblem(BOUNCE);
    expect(await send(EMAIL, "forwarded-reply")).toEqual({ sent: false, why: "blocked" });
    expect(asked).toBe(false);
    expect(await sends()).toMatchObject([{ outcome: "refused", messageId: null }]);
  });

  it("blocks an address Postmark says it suppressed, which it hadn't told us about", async () => {
    server.use(
      http.post(POSTMARK, () => HttpResponse.json({ ErrorCode: 406, Message: "Inactive recipient" }, { status: 422 })),
    );
    expect(await send(EMAIL, "staff-login")).toEqual({ sent: false, why: "blocked" });
    expect(await isBlocked("jo@example.org")).toBe(true);
    expect(await query("SELECT kind, can_reset, message_id FROM email_problems")).toEqual([
      { kind: "hard", can_reset: true, message_id: null },
    ]);
    expect(await sends()).toMatchObject([{ outcome: "refused" }]);
  });

  it("blocks an address Postmark suppressed with nothing more to do, for an email whose hooks don't ask", async () => {
    server.use(
      http.post(POSTMARK, () => HttpResponse.json({ ErrorCode: 406, Message: "Inactive recipient" }, { status: 422 })),
    );
    expect(await sendWith({}, EMAIL, "staff-alert")).toEqual({ sent: false, why: "blocked" });
    expect(await isBlocked("jo@example.org")).toBe(true);
  });

  it("tells staff, once, when Postmark refuses a politician's address", async () => {
    // The admin is told, on All for every part.
    await addAdmin();
    vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
    const mp = await addTestMp();
    const [{ email }] = await query<{ email: string }>("SELECT email FROM notable_people WHERE id = $1", [mp]);
    const alerts: string[] = [];
    server.use(
      http.post(POSTMARK, async ({ request }) => {
        const { To, Subject } = (await request.json()) as { To: string; Subject: string };
        if (To === email) return HttpResponse.json({ ErrorCode: 406, Message: "Inactive recipient" }, { status: 422 });
        alerts.push(Subject);
        return HttpResponse.json({ ErrorCode: 0, MessageID: "alert" });
      }),
    );
    expect(await send({ ...EMAIL, To: email }, "mailing")).toEqual({ sent: false, why: "blocked" });
    expect(alerts).toEqual([emailCopy.addressBlocked.title("Testy McTestface MP")]);
    expect(await send({ ...EMAIL, To: email }, "mailing")).toEqual({ sent: false, why: "blocked" });
    expect(alerts).toHaveLength(1);
  });

  it("blocks only the addresses Postmark names, and says it failed when they don't include the To", async () => {
    const refusal = (names: string) =>
      server.use(
        http.post(POSTMARK, () =>
          HttpResponse.json(
            {
              ErrorCode: 406,
              Message: `You tried to send to a recipient that has been marked as inactive. Found inactive addresses: ${names}. Inactive recipients are ones that have generated a hard bounce.`,
            },
            { status: 422 },
          ),
        ),
      );
    refusal("Copy@Example.org, other@example.org");
    expect(await send(EMAIL, "letter")).toEqual({
      sent: false,
      why: "refused",
      detail: expect.stringContaining("inactive"),
    });
    expect(await isBlocked("copy@example.org")).toBe(true);
    expect(await isBlocked("other@example.org")).toBe(true);
    expect(await isBlocked("jo@example.org")).toBe(false);
    // A Cc already blocked stays so.
    expect(await send(EMAIL, "letter")).toEqual({
      sent: false,
      why: "refused",
      detail: expect.stringContaining("inactive"),
    });
    refusal("jo@example.org");
    expect(await send(EMAIL, "letter")).toEqual({ sent: false, why: "blocked" });
    expect(await sends()).toMatchObject([{ outcome: "failed" }, { outcome: "failed" }, { outcome: "refused" }]);
  });

  it("says it failed, and logs it, when Postmark fails for any other reason", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(http.post(POSTMARK, () => HttpResponse.json({ ErrorCode: 300, Message: "Invalid" }, { status: 422 })));
    // What Postmark said, kept for the copy's tag.
    expect(await send(EMAIL, "staff-alert")).toEqual({ sent: false, why: "refused", detail: expect.any(String) });
    expect(error.mock.calls[0][0]).toBe(emailProblems.sendFailed({ purpose: "staff-alert" }).what);
    expect(await sends()).toMatchObject([{ outcome: "failed", messageId: null }]);
    expect(await isBlocked("jo@example.org")).toBe(false);
  });

  it("fails to be tried again when Postmark is down, busy or refuses our token, as the next email would fail the same", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const status of [500, 503, 429, 403, 401]) {
      server.use(http.post(POSTMARK, () => HttpResponse.json({ ErrorCode: 0, Message: "No" }, { status })));
      expect(await send(EMAIL, "staff-alert")).toEqual({
        sent: false,
        why: "later",
        // Our token refused lasts till someone fixes it; the rest pass by themselves.
        fixNeeded: status === 401,
        detail: expect.any(String),
      });
    }
  });

  it("fails to be tried again once someone has fixed the account, when Postmark won't send from it or has no token of ours", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const toFix = { sent: false, why: "later", fixNeeded: true, detail: expect.any(String) };
    // Postmark's answers for an account it hasn't approved, each a 422 with its own code, as an email's own fault is.
    for (const ErrorCode of [412, 413]) {
      server.use(http.post(POSTMARK, () => HttpResponse.json({ ErrorCode, Message: "Not approved" }, { status: 422 })));
      expect(await send(EMAIL, "staff-alert")).toEqual(toFix);
    }
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "");
    expect(await send(EMAIL, "staff-alert")).toEqual(toFix);
  });

  it("says one whose send broke off before an answer may have gone, so it's never sent again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(http.post(POSTMARK, () => HttpResponse.error()));
    expect(await send(EMAIL, "staff-alert")).toEqual({ sent: false, why: "may-have-gone" });
  });

  it("sends with a Message-ID of ours when given one, as a mailing's letter, counting it against its sender", async () => {
    let headers: unknown;
    server.use(
      http.post(POSTMARK, async ({ request }) => {
        headers = ((await request.json()) as { Headers: unknown }).Headers;
        return HttpResponse.json({ ErrorCode: 0, MessageID: "msg-2" });
      }),
    );
    expect(await send(EMAIL, "mailing", null, { sender: "jo@pauseai.uk", messageId: "m@pauseai.uk" })).toEqual({
      sent: true,
      id: "msg-2",
      messageId: "m@pauseai.uk",
      threadId: null,
      backend: { name: "postmark" },
    });
    expect(headers).toEqual([{ Name: "Message-ID", Value: "<m@pauseai.uk>" }]);
    expect(
      await query("SELECT sends.provider, sender, rfc_message_id FROM sends JOIN email_sends ON send_id = id"),
    ).toEqual([{ provider: "postmark", sender: "jo@pauseai.uk", rfc_message_id: "m@pauseai.uk" }]);
  });

  it("sends an email written only as text with its words as HTML too, its links as written", async () => {
    const bodies: Record<string, unknown>[] = [];
    server.use(
      http.post(POSTMARK, async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>);
        return HttpResponse.json({ ErrorCode: 0, MessageID: "msg-3" });
      }),
    );
    const TextBody = "Follow this link:\n\nhttps://pauseai.uk/staff";
    await send({ ...EMAIL, TextBody }, "staff-login");
    expect(bodies[0]).toMatchObject({
      TextBody,
      HtmlBody: '<p>Follow this link:</p>\n<p><a href="https://pauseai.uk/staff">https://pauseai.uk/staff</a></p>',
      TrackLinks: "None",
    });

    // One with HTML of its own, a letter or a mailing, goes as it's written; one with no words gets none.
    await send({ ...EMAIL, HtmlBody: "<p><em>T</em></p>" }, "mailing");
    expect(bodies[1]).toMatchObject({ TextBody: "T", HtmlBody: "<p><em>T</em></p>" });
    expect(bodies[1]).not.toHaveProperty("TrackLinks");
    await send({ ...EMAIL, TextBody: "" }, "relay");
    expect(bodies[2]).not.toHaveProperty("HtmlBody");
    expect(bodies[2]).not.toHaveProperty("TrackLinks");
  });
});

describeWithDatabase("send by Gmail", () => {
  useTestDatabase();
  const GMAIL = { name: "gmail" as const, account: "jo@pauseai.uk" };
  const SEND = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

  it("sends as the account, with a Message-ID of ours, and logs the backend, sender and thread", async () => {
    await connectTestGmail();
    let auth: string | null = null;
    let message = "";
    server.use(
      http.post(SEND, async ({ request }) => {
        auth = request.headers.get("authorization");
        message = Buffer.from(((await request.json()) as { raw: string }).raw, "base64url").toString();
        return HttpResponse.json({ id: "g1", threadId: "t1" });
      }),
    );
    const sent = await send({ ...EMAIL, Tag: "mailing" }, "mailing", null, { backend: GMAIL });
    // Written only as text, so its words go as HTML too.
    expect(message).toContain("Content-Type: text/plain; charset=utf-8");
    expect(message).toContain(
      `Content-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from("<p>T</p>").toString("base64")}`,
    );
    expect(sent).toEqual({
      sent: true,
      id: "g1",
      messageId: expect.stringMatching(/@pauseai\.uk$/),
      threadId: "t1",
      backend: { name: "gmail", account: expect.any(String) },
    });
    expect(auth).toBe("Bearer fixture-access:jo@pauseai.uk");
    expect(
      await query(
        `SELECT sends.provider, sender, message_id, rfc_message_id, gmail_thread_id FROM sends JOIN email_sends ON send_id = id`,
      ),
    ).toEqual([
      {
        provider: "gmail",
        sender: "jo@pauseai.uk",
        message_id: "g1",
        rfc_message_id: (sent as { messageId: string }).messageId,
        gmail_thread_id: "t1",
      },
    ]);
    await send(EMAIL, "mailing", null, { backend: GMAIL, messageId: "given@pauseai.uk" });
    expect(
      await query("SELECT rfc_message_id FROM sends JOIN email_sends ON send_id = id ORDER BY id DESC LIMIT 1"),
    ).toEqual([{ rfc_message_id: "given@pauseai.uk" }]);
  });

  it("keeps the Message-ID Gmail sent it with, when Gmail gave it one of its own, which replies and bounces name", async () => {
    await connectTestGmail();
    server.use(
      http.post(SEND, () => HttpResponse.json({ id: "g2", threadId: "t2" })),
      http.get("https://gmail.googleapis.com/gmail/v1/users/me/messages/g2", () =>
        HttpResponse.json({
          id: "g2",
          threadId: "t2",
          internalDate: "0",
          payload: { headers: [{ name: "Message-ID", value: "<CAGt2Eo1@mail.gmail.com>" }] },
        }),
      ),
    );
    expect(await send(EMAIL, "mailing", null, { backend: GMAIL })).toMatchObject({
      messageId: "CAGt2Eo1@mail.gmail.com",
    });
    expect(await query("SELECT rfc_message_id FROM email_sends")).toEqual([
      { rfc_message_id: "CAGt2Eo1@mail.gmail.com" },
    ]);
  });

  it("says one went that went, though logging it failed, reporting it, so it's never taken for one that didn't", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await connectTestGmail();
    server.use(http.post(SEND, () => HttpResponse.json({ id: "g3", threadId: "t3" })));
    await refuseWrites("sends", "NEW.outcome = 'sent'", "INSERT");
    expect(await send(EMAIL, "mailing", null, { backend: GMAIL })).toMatchObject({ sent: true, id: "g3" });
    expect(String(error.mock.calls.at(-1)![0])).toContain("mailing");
  });

  it("fails to be tried again when Gmail answers that it's busy, down or refusing the account, and not when it refuses the email", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await connectTestGmail();
    for (const [status, came] of [
      [429, { why: "later", fixNeeded: false }],
      [503, { why: "later", fixNeeded: false }],
      [401, { why: "later", fixNeeded: true }],
      [403, { why: "later", fixNeeded: false }],
      [400, { why: "refused" }],
      [404, { why: "refused" }],
    ] as const) {
      server.use(http.post(SEND, () => new HttpResponse("No", { status })));
      expect(await send(EMAIL, "mailing", null, { backend: GMAIL })).toEqual({
        sent: false,
        ...came,
        detail: expect.any(String),
      });
    }
  });

  it("says Gmail's access revoked needs fixing, as it never passes by itself", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await connectTestGmail();
    server.use(
      http.post("https://oauth2.googleapis.com/token", () =>
        HttpResponse.json({ error: "invalid_grant" }, { status: 400 }),
      ),
    );
    expect(await send(EMAIL, "mailing", null, { backend: GMAIL })).toEqual({
      sent: false,
      why: "later",
      fixNeeded: true,
      detail: expect.any(String),
    });
  });

  it("fails to be tried again once it's connected, saying which account, when the account isn't connected", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await send(EMAIL, "mailing", null, { backend: GMAIL })).toEqual({
      sent: false,
      why: "later",
      fixNeeded: true,
      detail: expect.any(String),
    });
    expect(error.mock.calls[0][0]).toBe(
      emailProblems.sendFailedByGmail({ purpose: "mailing", account: staffAccount("jo@pauseai.uk") }).what,
    );
    expect(
      await query("SELECT outcome, sends.provider, sender, rfc_message_id FROM sends JOIN email_sends ON send_id = id"),
    ).toEqual([{ outcome: "failed", provider: "gmail", sender: "jo@pauseai.uk", rfc_message_id: null }]);
  });

  it("fails to be tried again when it breaks off before the email is handed to Gmail, as nothing went", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await connectTestGmail();
    const sent: unknown[] = [];
    server.use(
      http.post("https://oauth2.googleapis.com/token", () => HttpResponse.error()),
      http.post(SEND, () => {
        sent.push(1);
        return HttpResponse.json({ id: "g1", threadId: "t1" });
      }),
    );
    expect(await send(EMAIL, "mailing", null, { backend: GMAIL })).toEqual({
      sent: false,
      why: "later",
      fixNeeded: false,
      detail: expect.any(String),
    });
    expect(sent).toEqual([]);
  });

  it("says one whose send to Gmail broke off may have gone", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await connectTestGmail();
    server.use(http.post(SEND, () => HttpResponse.error()));
    expect(await send(EMAIL, "mailing", null, { backend: GMAIL })).toEqual({ sent: false, why: "may-have-gone" });
  });

  it("fails to be tried again, sending nothing, when its sender has no way to reach Gmail", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await connectTestGmail();
    const blocked = vi.fn();
    expect(await sendWith({ blocked }, EMAIL, "mailing", null, { backend: GMAIL })).toEqual({
      sent: false,
      why: "later",
      fixNeeded: false,
      detail: "No way to reach jo@pauseai.uk's Gmail",
    });
    expect(error.mock.calls[0][0]).toBe(
      emailProblems.sendFailedByGmail({ purpose: "mailing", account: staffAccount("jo@pauseai.uk") }).what,
    );
    expect(await query("SELECT outcome FROM sends")).toEqual([{ outcome: "failed" }]);
  });
});

describeWithDatabase("recordProblem", () => {
  useTestDatabase();

  it("records a soft bounce without blocking the address", async () => {
    expect(await recordProblem({ ...BOUNCE, kind: "soft" })).toBe(false);
    expect(await isBlocked("jo@example.org")).toBe(false);
    expect(await query("SELECT address, kind, reason, details FROM email_problems")).toEqual([
      { address: "jo@example.org", kind: "soft", reason: "Unknown user", details: {} },
    ]);
    expect(await audit()).toEqual([]);
  });

  it("blocks the address for a hard bounce, once, and the audit log says so", async () => {
    expect(await recordProblem({ ...BOUNCE, details: { type: "HardBounce" } })).toBe(true);
    expect(await recordProblem(BOUNCE)).toBe(false);
    expect(await isBlocked("JO@example.org")).toBe(true);
    expect(await query("SELECT details FROM email_problems ORDER BY id")).toEqual([
      { details: { type: "HardBounce" } },
      { details: {} },
    ]);
    expect(await audit()).toEqual([
      { actor: "postmark", action: "block address", details: { address: "jo@example.org", kind: "hard" } },
    ]);
  });

  it("says a bounce read from a staff member's Gmail was Gmail's, not Postmark's", async () => {
    expect(await recordProblem({ ...BOUNCE, gmailMessageId: "g-1", gmailAccount: "jo@pauseai.uk" })).toBe(true);
    expect(await audit()).toEqual([
      { actor: "gmail", action: "block address", details: { address: "jo@example.org", kind: "hard" } },
    ]);
  });

  it("lets a complaint take over a bounce's block, as it can't be reset, but not the other way round", async () => {
    await recordProblem(BOUNCE);
    expect(await recordProblem({ ...BOUNCE, kind: "complaint", canReset: true })).toBe(true);
    expect(await recordProblem(BOUNCE)).toBe(false);
    expect(await recordProblem({ ...BOUNCE, kind: "complaint" })).toBe(false);
    expect(await blockOn(BOUNCE.address)).toMatchObject({ kind: "complaint", canReset: false });
  });
});

describeWithDatabase("send, of a broadcast's copy", () => {
  useTestDatabase();

  it("goes on Postmark's broadcast stream with its own headers and Message-ID, and is kept with its copy", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "token");
    const mailing = await addRow("mailings", {
      title: "",
      topic: "newsletter",
      filter: {},
      body: {},
      created_by: "jo@pauseai.uk",
    });
    const { id: copy } = await addRow("broadcast_messages", { mailing_id: mailing.id, status: "scheduled" });
    let body: { MessageStream: string; Headers: { Name: string; Value: string }[] } | undefined;
    server.use(
      http.post(POSTMARK, async ({ request }) => {
        body = (await request.json()) as typeof body;
        return HttpResponse.json({ ErrorCode: 0, MessageID: "pm-1" });
      }),
    );
    const unsubscribe = { Name: "List-Unsubscribe", Value: "<https://pauseai.uk/api/unsubscribe/t>" };
    expect(
      await send({ ...EMAIL, Headers: [unsubscribe] }, "broadcast", null, {
        stream: "broadcast",
        messageId: "copy-1@pauseai.uk",
        copyId: copy,
      }),
    ).toMatchObject({ sent: true, id: "pm-1", messageId: "copy-1@pauseai.uk" });
    expect(body).toMatchObject({
      MessageStream: "broadcast",
      Headers: [unsubscribe, { Name: "Message-ID", Value: "<copy-1@pauseai.uk>" }],
    });
    expect(
      await query(
        "SELECT rfc_message_id AS rfc, broadcast_message_id::int AS copy FROM sends JOIN email_sends ON send_id = id",
      ),
    ).toEqual([{ rfc: "copy-1@pauseai.uk", copy }]);
    // With headers of its own and no Message-ID, they go as they are.
    await send({ ...EMAIL, Headers: [unsubscribe] }, "broadcast");
    expect(body).toMatchObject({ MessageStream: "outbound", Headers: [unsubscribe] });
  });
});

describeWithDatabase("send to an address with “Do not email”", () => {
  useTestDatabase();

  it("refuses all but what the person asked for or did", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "token");
    server.use(http.post(POSTMARK, () => HttpResponse.json({ ErrorCode: 0, MessageID: "m" })));
    await addRow("opt_outs", {
      address: "jo@example.org",
      source: "civicrm-check",
      source_ref: "x",
      unsubscribed_at: sql("now()"),
    });
    const email = { From: "a@notify.pauseai.uk", To: "jo@example.org", Subject: "S", TextBody: "T" };
    expect(await send(email, "mailing")).toEqual({ sent: false, why: "blocked" });
    expect(await send(email, "preferences-link")).toMatchObject({ sent: true });
    // An event message's copy, a broadcast to someone going to the event it's about.
    expect(await send(email, "broadcast", null, { transactional: true })).toMatchObject({ sent: true });
  });
});

describeWithDatabase("liftBlock", () => {
  useTestDatabase();

  it("asks Postmark to send to it again, unblocks it, and logs who and why", async () => {
    let asked: unknown;
    server.use(
      http.post(UNSUPPRESS, async ({ request }) => {
        asked = await request.json();
        return HttpResponse.json({ Suppressions: [] });
      }),
    );
    await recordProblem(BOUNCE);
    expect(await liftBlock("jo@example.org", "samuel.whitlock@pauseai.uk", "Fixed", LIFTS)).toBe(true);
    expect(asked).toEqual({ Suppressions: [{ EmailAddress: "jo@example.org" }] });
    expect(await isBlocked("jo@example.org")).toBe(false);
    expect((await audit()).at(-1)).toEqual({
      actor: "samuel.whitlock@pauseai.uk",
      action: "unblock address",
      details: { address: "jo@example.org", note: "Fixed" },
    });
    // The problem stays, as history.
    expect(await query("SELECT count(*)::int AS n FROM email_problems")).toEqual([{ n: 1 }]);
  });

  it("unblocks a bounce read from a Gmail without asking Postmark, which never suppressed it", async () => {
    let asked = false;
    server.use(
      http.post(UNSUPPRESS, () => {
        asked = true;
        return HttpResponse.json({ Suppressions: [] });
      }),
    );
    await recordProblem({ ...BOUNCE, gmailMessageId: "g-1", gmailAccount: "jo@pauseai.uk" });
    expect(await liftBlock("jo@example.org", "samuel.whitlock@pauseai.uk", "Fixed", LIFTS)).toBe(true);
    expect(asked).toBe(false);
    expect(await isBlocked("jo@example.org")).toBe(false);
  });

  it("refuses a complaint, one Postmark can't reset, and an address that isn't blocked", async () => {
    await recordProblem({ ...BOUNCE, kind: "complaint" });
    await recordProblem({ ...BOUNCE, address: "b@example.org", canReset: false });
    expect(await liftBlock("jo@example.org", "samuel.whitlock@pauseai.uk", "Fixed", LIFTS)).toBe(false);
    expect(await liftBlock("b@example.org", "samuel.whitlock@pauseai.uk", "Fixed", LIFTS)).toBe(false);
    expect(await liftBlock("c@example.org", "samuel.whitlock@pauseai.uk", "Fixed", LIFTS)).toBe(false);
    expect(await isBlocked("jo@example.org")).toBe(true);
  });

  it("leaves it blocked if Postmark can't be reached", async () => {
    server.use(http.post(UNSUPPRESS, () => new HttpResponse(null, { status: 500 })));
    await recordProblem(BOUNCE);
    await expect(liftBlock("jo@example.org", "samuel.whitlock@pauseai.uk", "Fixed", LIFTS)).rejects.toThrow("500");
    expect(await isBlocked("jo@example.org")).toBe(true);
  });

  it("refuses without a note, before asking Postmark, and the audit log refuses one without a note too", async () => {
    let asked = false;
    server.use(
      http.post(UNSUPPRESS, () => {
        asked = true;
        return HttpResponse.json({ Suppressions: [] });
      }),
    );
    await recordProblem(BOUNCE);
    expect(await liftBlock("jo@example.org", "samuel.whitlock@pauseai.uk", " ", LIFTS)).toBe(false);
    expect(asked).toBe(false);
    expect(await isBlocked("jo@example.org")).toBe(true);
    await expect(
      query("INSERT INTO audit_log (actor, action, details) VALUES ('x', 'unblock address', '{\"note\": \" \"}')"),
    ).rejects.toThrow(/audit_log_unblock_note/);
    await expect(
      query("INSERT INTO audit_log (actor, action, details) VALUES ('x', 'unblock address', '{}')"),
    ).rejects.toThrow(/audit_log_unblock_note/);
  });

  it("says it wasn't unblocked if someone else got there first", async () => {
    await recordProblem(BOUNCE);
    server.use(
      http.post(UNSUPPRESS, async () => {
        await query("DELETE FROM email_blocks");
        return HttpResponse.json({ Suppressions: [] });
      }),
    );
    expect(await liftBlock("jo@example.org", "samuel.whitlock@pauseai.uk", "Fixed", LIFTS)).toBe(false);
    expect((await audit()).map((a) => a.action)).toEqual(["block address"]);
  });
});

describeWithDatabase("emailBlocks and blockOn", () => {
  useTestDatabase();

  it("give each blocked address with whose it is, the letter that found it out, and emails not sent since", async () => {
    const mp = await addTestMp();
    const polly = await addTestPolitician({ email: "Test-MP@parliament.example" });
    const letterId = await addTestLetter({ politicianId: mp, senderName: "Jane", senderEmail: "jane@example.com" });
    await addEmailSends({
      at: sql("now() - interval '1 day'"),
      purpose: "letter",
      letter_id: letterId,
      address: "test-mp@parliament.example",
      message_id: "msg-1",
    });
    await recordProblem({ ...BOUNCE, address: "test-mp@parliament.example" });
    await recordProblem({ ...BOUNCE, address: "other@example.org", messageId: null, kind: "complaint" });
    await recordProblem({
      ...BOUNCE,
      address: "soft@example.org",
      messageId: null,
      kind: "soft",
      gmailMessageId: "g1",
    });
    await recordProblem({
      ...BOUNCE,
      address: "read@example.org",
      messageId: null,
      gmailMessageId: "g2",
      details: { status: "5.1.1", account: "jo@pauseai.uk" },
    });
    // One refused before the bounce, which doesn't count, and one after.
    await addEmailSends(
      {
        at: sql("now() - interval '2 days'"),
        purpose: "letter",
        address: "test-mp@parliament.example",
        outcome: "refused",
      },
      {
        at: sql("now() + interval '1 minute'"),
        purpose: "letter",
        address: "test-mp@parliament.example",
        outcome: "refused",
      },
    );

    expect(await emailBlocks(["test-mp@parliament.example"], false)).toEqual([
      {
        address: "test-mp@parliament.example",
        kind: "hard",
        reason: "Unknown user",
        since: expect.any(Date),
        canReset: true,
        foundInGmail: false,
        mailbox: null,
        politicians: [
          { id: polly, name: "Polly Placeholder", isTest: false },
          { id: mp, name: "Testy McTestface MP", isTest: true },
        ],
        // Politicians' lists never name a supporter.
        supporters: [],
        letter: { id: letterId, to: "Testy McTestface MP" },
        purpose: "letter",
        copy: null,
        refused: 1,
      },
    ]);
    expect(await emailBlocks(["other@example.org"], true)).toEqual([
      expect.objectContaining({
        address: "other@example.org",
        kind: "complaint",
        politicians: [],
        supporters: [],
        letter: null,
        purpose: null,
        refused: 0,
      }),
    ]);
    // A bounce read from a mailbox says which.
    expect(await emailBlocks(["read@example.org"], true)).toEqual([
      expect.objectContaining({ foundInGmail: true, mailbox: "jo@pauseai.uk" }),
    ]);
    // A supporter's address names them, as the supporters list does: the newest name they gave.
    await addTestContact(1, "other@example.org", { name: "Olly Other" });
    const { id: olly } = await addRow("supporters", {});
    await addRow("supporter_links", { supporter_id: olly, civicrm_contact_id: 1, matched_value: "other@example.org" });
    // Linked, as the imports link: the kept supporters list made again.
    await query("SELECT refresh_supporters_list()");
    expect((await emailBlocks(["other@example.org"], true))[0].supporters).toEqual([{ id: olly, name: "Olly Other" }]);
    expect((await emailBlocks(["other@example.org"], false))[0].supporters).toEqual([]);

    expect(await blockOn("Test-MP@parliament.example")).toMatchObject({ address: "test-mp@parliament.example" });
    expect(await blockOn("soft@example.org")).toBeUndefined();
    expect(await blockOn(null)).toBeUndefined();
  });

  it("isPoliticianAddress says whether an address is a politician's, however it's written", async () => {
    await addTestPolitician({ email: "Polly@example.org" });
    expect(await isPoliticianAddress("polly@example.org")).toBe(true);
    expect(await isPoliticianAddress('"Polly" <POLLY@example.org>')).toBe(true);
    expect(await isPoliticianAddress("jane@example.com")).toBe(false);
  });
});

it("says what sent an email, for its event: the backend, and a Gmail's account", () => {
  expect(sentBy({ name: "postmark" })).toEqual({ backend: "postmark" });
  expect(sentBy({ name: "gmail", account: "jo@pauseai.uk" })).toEqual({ backend: "gmail", account: "jo@pauseai.uk" });
});

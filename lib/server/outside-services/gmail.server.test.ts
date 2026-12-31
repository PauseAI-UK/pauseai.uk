import { ALLIANCE_HOST, ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { readOutbox } from "@/lib/server/fixtures/outbox";
import { parseMime } from "@/lib/email-parsing/mime.server";
import {
  exchangeGmailCode,
  gmailAccessToken,
  gmailConsentUrl,
  GmailError,
  googleLoginAccount,
  googleLoginUrl,
  gmailFullMessage,
  gmailThreadMessageIds,
  gmailHistory,
  gmailMessageHeaders,
  gmailProfile,
  gmailSendName,
  gmailRawMessage,
  revokeGmail,
  gmailLabel,
  labelGmailMessage,
  searchGmail,
  sendGmail,
  sendRawGmail,
  trashGmailMessage,
  unlessGone,
} from "./gmail.server";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const TOKEN = "https://oauth2.googleapis.com/token";
const EMAIL = {
  From: '"Jo" <jo@pauseai.uk>',
  To: '"Polly" <polly@example.org>',
  Subject: "Hello",
  TextBody: "Hi",
  MessageId: "m1@pauseai.uk",
  Date: new Date("2026-11-02T10:00:00Z"),
};

beforeEach(() => {
  vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");
});
afterEach(() => vi.unstubAllEnvs());

describe("consent", () => {
  it("asks Google for sending and reading, offline, for the account, coming back with the state", () => {
    const url = new URL(gmailConsentUrl("jo@pauseai.uk", "https://pauseai.uk/staff/api/gmail/callback", "st"));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: "client-id",
      redirect_uri: "https://pauseai.uk/staff/api/gmail/callback",
      response_type: "code",
      scope: [
        "https://www.googleapis.com/auth/gmail.send",
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/userinfo.profile",
      ].join(" "),
      access_type: "offline",
      prompt: "consent",
      login_hint: "jo@pauseai.uk",
      state: "st",
    });
  });

  it("asks the letters inbox for labelling and trashing too", () => {
    const url = new URL(gmailConsentUrl("letters@pauseai.uk", "https://pauseai.uk/cb", "st", true));
    expect(url.searchParams.get("scope")!.split(" ")).toContain("https://www.googleapis.com/auth/gmail.modify");
  });

  it("with fixtures, comes straight back with a code naming the account, and needs no client", () => {
    vi.stubEnv("DATA_FIXTURES", "1");
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    expect(gmailConsentUrl("jo@pauseai.uk", "https://pauseai.uk/cb", "st")).toBe(
      "https://pauseai.uk/cb?code=fixture%3Ajo%40pauseai.uk&state=st",
    );
  });

  it("needs the client's ID and secret, but for fixtures", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    expect(() => gmailConsentUrl("jo@pauseai.uk", "https://pauseai.uk/cb", "st")).toThrow(
      new GmailError("GOOGLE_CLIENT_ID isn't set", 0),
    );
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    expect(await gmailAccessToken("refresh").catch((error: unknown) => error)).toMatchObject({
      message: "GOOGLE_CLIENT_SECRET isn't set",
      kind: "unauthorised",
      sendFault: "fix",
    });
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    vi.stubEnv("DATA_FIXTURES", "1");
    expect(gmailConsentUrl("jo@pauseai.uk", "https://pauseai.uk/cb", "st")).toContain("code=fixture");
    expect(await gmailAccessToken("fixture-refresh:jo@pauseai.uk")).toMatchObject({
      token: "fixture-access:jo@pauseai.uk",
    });
  });
});

describe("logging in", () => {
  it("asks Google for the address and name, offering the organisation's domain's accounts to choose from", () => {
    const url = new URL(googleLoginUrl("https://pauseai.uk/staff/api/google/callback", "st", ["pauseai.uk"]));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: "client-id",
      redirect_uri: "https://pauseai.uk/staff/api/google/callback",
      response_type: "code",
      scope: "openid email profile",
      hd: "pauseai.uk",
      prompt: "select_account",
      state: "st",
    });
    // With more than one domain, Google offers any of the Workspace's.
    const both = new URL(googleLoginUrl(`${ALLIANCE_ORIGIN}/cb`, "st", ["pauseai.uk", ALLIANCE_HOST]));
    expect(both.searchParams.get("hd")).toBe("*");
  });

  it("with fixtures, comes straight back with a code naming the browser's account, or staff@ if it has none", () => {
    vi.stubEnv("DATA_FIXTURES", "1");
    expect(googleLoginUrl("https://pauseai.uk/cb", "st", ["pauseai.uk"], "jo@pauseai.uk")).toBe(
      "https://pauseai.uk/cb?code=fixture%3Ajo%40pauseai.uk&state=st",
    );
    expect(googleLoginUrl("https://pauseai.uk/cb", "st", ["pauseai.uk"])).toBe(
      "https://pauseai.uk/cb?code=fixture%3Astaff%40pauseai.uk&state=st",
    );
  });

  /** Google answering the code with an ID token of `claims`, or with `body` as it is. */
  function idToken(claims: unknown, body?: unknown) {
    const token = `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;
    server.use(http.post(TOKEN, () => HttpResponse.json(body ?? { access_token: "a", id_token: token })));
  }

  it("takes the verified address from Google's ID token, in lower case, and the name, with the same redirect", async () => {
    let form: URLSearchParams | undefined;
    server.use(
      http.post(TOKEN, async ({ request }) => {
        form = new URLSearchParams(await request.text());
        const claims = Buffer.from(
          JSON.stringify({ email: "Jo@PauseAI.uk", email_verified: true, name: " Jo Bloggs " }),
        );
        return HttpResponse.json({ id_token: `e30.${claims.toString("base64url")}.sig` });
      }),
    );
    expect(await googleLoginAccount("code-1", "https://pauseai.uk/cb")).toEqual({
      email: "jo@pauseai.uk",
      name: "Jo Bloggs",
    });
    expect(Object.fromEntries(form!)).toMatchObject({
      code: "code-1",
      redirect_uri: "https://pauseai.uk/cb",
      grant_type: "authorization_code",
      client_secret: "client-secret",
    });
  });

  it("gives an empty name when Google gives none", async () => {
    idToken({ email: "jo@pauseai.uk", email_verified: true });
    expect(await googleLoginAccount("c", "https://pauseai.uk/cb")).toEqual({ email: "jo@pauseai.uk", name: "" });
  });

  it("gives no address Google hasn't verified, and fails on a token that names none", async () => {
    idToken({ email: "jo@pauseai.uk", email_verified: false });
    expect(await googleLoginAccount("c", "https://pauseai.uk/cb")).toBeUndefined();
    const unreadable = { service: "gmail", kind: "unreadable" };
    idToken({ email_verified: true });
    await expect(googleLoginAccount("c", "https://pauseai.uk/cb")).rejects.toMatchObject(unreadable);
    idToken(null, { id_token: "not-a-token" });
    await expect(googleLoginAccount("c", "https://pauseai.uk/cb")).rejects.toMatchObject(unreadable);
    idToken(null, { access_token: "a" });
    await expect(googleLoginAccount("c", "https://pauseai.uk/cb")).rejects.toMatchObject(unreadable);
  });

  it("fails when Google refuses the code", async () => {
    server.use(http.post(TOKEN, () => HttpResponse.json({ error: "invalid_grant" }, { status: 400 })));
    await expect(googleLoginAccount("c", "https://pauseai.uk/cb")).rejects.toThrow(GmailError);
  });
});

describe("tokens", () => {
  it("trades a code for a refresh token, with the client's secret", async () => {
    let form: URLSearchParams | undefined;
    server.use(
      http.post(TOKEN, async ({ request }) => {
        form = new URLSearchParams(await request.text());
        return HttpResponse.json({ access_token: "a", refresh_token: "r", expires_in: 3599 });
      }),
    );
    expect(await exchangeGmailCode("code-1", "https://pauseai.uk/cb")).toBe("r");
    expect(Object.fromEntries(form!)).toEqual({
      code: "code-1",
      redirect_uri: "https://pauseai.uk/cb",
      grant_type: "authorization_code",
      client_id: "client-id",
      client_secret: "client-secret",
    });
  });

  it("refuses an answer with no refresh token", async () => {
    server.use(http.post(TOKEN, () => HttpResponse.json({ access_token: "a" })));
    await expect(exchangeGmailCode("c", "https://pauseai.uk/cb")).rejects.toThrow("refresh_token: ");
    server.use(http.post(TOKEN, () => new HttpResponse("not json")));
    await expect(exchangeGmailCode("c", "https://pauseai.uk/cb")).rejects.toThrow("isn't JSON");
  });

  it("gets an access token from a refresh token, with how long it lasts", async () => {
    expect(await gmailAccessToken("fixture-refresh:jo@pauseai.uk")).toEqual({
      token: "fixture-access:jo@pauseai.uk",
      expiresIn: 3599,
    });
  });

  it("says a refresh token was revoked when Google calls it an invalid grant", async () => {
    server.use(http.post(TOKEN, () => HttpResponse.json({ error: "invalid_grant" }, { status: 400 })));
    const error = await gmailAccessToken("r").catch((e: unknown) => e);
    expect(error).toMatchObject({
      revoked: true,
      status: 400,
      message: "Google refused the token request: 400 invalid_grant",
    });
    server.use(http.post(TOKEN, () => new HttpResponse("down", { status: 503 })));
    expect(await gmailAccessToken("r").catch((e: unknown) => e)).toMatchObject({ revoked: false, status: 503 });
  });

  it("revokes a token, minding only an answer that isn't Google's no-such-token", async () => {
    await expect(revokeGmail("r")).resolves.toBeUndefined();
    server.use(http.post("https://oauth2.googleapis.com/revoke", () => new HttpResponse(null, { status: 400 })));
    await expect(revokeGmail("r")).resolves.toBeUndefined();
    server.use(http.post("https://oauth2.googleapis.com/revoke", () => new HttpResponse(null, { status: 500 })));
    await expect(revokeGmail("r")).rejects.toThrow("refused to revoke");
  });
});

describe("the Gmail API", () => {
  it("gives a message's text parts and its attachments' names, without their content", async () => {
    const text = (value: string) => ({ data: Buffer.from(value).toString("base64url") });
    server.use(
      http.get(`${API}/messages/m1`, () =>
        HttpResponse.json({
          id: "m1",
          threadId: "t1",
          internalDate: "5",
          payload: {
            mimeType: "multipart/mixed",
            headers: [{ name: "Subject", value: "Hello" }],
            parts: [
              { mimeType: "text/plain", body: text("Hi") },
              { mimeType: "text/html", body: text("<b>Hi</b>") },
              { mimeType: "application/pdf", filename: "a.pdf", body: {} },
              { mimeType: "image/png" },
            ],
          },
        }),
      ),
      // One with nothing in it, not even a header.
      http.get(`${API}/messages/m2`, () =>
        HttpResponse.json({ id: "m2", threadId: "t2", internalDate: "6", payload: {} }),
      ),
    );
    expect(await gmailFullMessage("tok", "m2")).toMatchObject({ plain: "", html: "", files: [], headers: new Map() });
    const message = await gmailFullMessage("tok", "m1");
    expect(message).toMatchObject({ id: "m1", plain: "Hi", html: "<b>Hi</b>", files: ["a.pdf"], labelIds: [] });
    expect(message.headers.get("subject")).toBe("Hello");
  });

  it("reads a part in the charset its own headers name", async () => {
    server.use(
      http.get(`${API}/messages/m1`, () =>
        HttpResponse.json({
          id: "m1",
          threadId: "t1",
          internalDate: "5",
          payload: {
            mimeType: "text/plain",
            headers: [{ name: "Content-Type", value: "text/plain; charset=ISO-8859-1" }],
            body: { data: Buffer.from("Caf\u00e9", "latin1").toString("base64url") },
          },
        }),
      ),
    );
    expect((await gmailFullMessage("tok", "m1")).plain).toBe("Caf\u00e9");
  });

  it("lists a thread's messages", async () => {
    server.use(
      http.get(`${API}/threads/t1`, () => HttpResponse.json({ messages: [{ id: "a" }, { id: "b" }] })),
      http.get(`${API}/threads/t2`, () => HttpResponse.json({})),
    );
    expect(await gmailThreadMessageIds("tok", "t1")).toEqual(["a", "b"]);
    expect(await gmailThreadMessageIds("tok", "t2")).toEqual([]);
  });

  it("reads the account's profile with its access token", async () => {
    expect(await gmailProfile("fixture-access:jo@pauseai.uk")).toEqual({
      emailAddress: "jo@pauseai.uk",
      historyId: "1000",
    });
  });

  it("sends the email as MIME, in base64url", async () => {
    let raw = "";
    server.use(
      http.post(`${API}/messages/send`, async ({ request }) => {
        raw = Buffer.from(((await request.json()) as { raw: string }).raw, "base64url").toString();
        return HttpResponse.json({ id: "g1", threadId: "t1" });
      }),
    );
    expect(await sendGmail("tok", EMAIL)).toEqual({ id: "g1", threadId: "t1" });
    expect(parseMime(raw).headers.get("message-id")).toBe("<m1@pauseai.uk>");
  });

  it("with fixtures, writes what it sends to the outbox too", async () => {
    const dir = mkdtempSync(join(tmpdir(), "outbox-"));
    try {
      vi.stubEnv("DATA_FIXTURES", "1");
      vi.stubEnv("OUTBOX_DIR", dir);
      expect(await sendGmail("fixture-access:jo@pauseai.uk", EMAIL)).toEqual({
        id: expect.any(String),
        threadId: expect.any(String),
      });
      expect(readOutbox(dir)).toMatchObject([{ To: '"Polly" <polly@example.org>', Subject: "Hello" }]);
      vi.stubEnv("OUTBOX_DIR", "");
      await sendGmail("fixture-access:jo@pauseai.uk", EMAIL);
      expect(readOutbox(dir)).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("gives the name the account's own address sends as, or none when it has none", async () => {
    server.use(
      http.get(`${API}/settings/sendAs`, () =>
        HttpResponse.json({
          sendAs: [
            { sendAsEmail: "alias@pauseai.uk", displayName: "An alias" },
            { sendAsEmail: "jo@pauseai.uk", displayName: "Jo Staff", isPrimary: true },
          ],
        }),
      ),
    );
    expect(await gmailSendName("tok")).toBe("Jo Staff");
    server.use(
      http.get(`${API}/settings/sendAs`, () =>
        HttpResponse.json({ sendAs: [{ sendAsEmail: "jo@pauseai.uk", isPrimary: true }] }),
      ),
    );
    // None of its own: the Google account's, if the token may see it; nothing, if it may not, or there's none.
    server.use(
      http.get("https://openidconnect.googleapis.com/v1/userinfo", () => HttpResponse.json({ name: "Jo Google" })),
    );
    expect(await gmailSendName("tok")).toBe("Jo Google");
    server.use(http.get("https://openidconnect.googleapis.com/v1/userinfo", () => HttpResponse.json({})));
    expect(await gmailSendName("tok")).toBe("");
    server.use(
      http.get("https://openidconnect.googleapis.com/v1/userinfo", () => new HttpResponse(null, { status: 403 })),
    );
    expect(await gmailSendName("tok")).toBe("");
  });

  it("fails as Gmail's, unreadable, on an answer that's ok but isn't JSON", async () => {
    const page = () => new HttpResponse("<html>Sorry</html>", { status: 200 });
    server.use(http.get(`${API}/profile`, page));
    await expect(gmailProfile("tok")).rejects.toMatchObject({ service: "gmail", kind: "unreadable", status: 200 });
    server.use(
      http.get(`${API}/settings/sendAs`, () => HttpResponse.json({ sendAs: [] })),
      http.get("https://openidconnect.googleapis.com/v1/userinfo", page),
    );
    await expect(gmailSendName("tok")).rejects.toMatchObject({ service: "gmail", kind: "unreadable", status: 200 });
  });

  it("says what Gmail refused", async () => {
    server.use(http.get(`${API}/profile`, () => new HttpResponse(null, { status: 401 })));
    await expect(gmailProfile("tok")).rejects.toMatchObject({
      status: 401,
      message: "Gmail answered 401 for /profile",
    });
  });

  it("lists the messages added since a history ID, page by page, each once", async () => {
    const asked: string[] = [];
    server.use(
      http.get(`${API}/history`, ({ request }) => {
        const params = new URL(request.url).searchParams;
        asked.push(params.toString());
        return params.get("pageToken")
          ? HttpResponse.json({ history: [{ messagesAdded: [{ message: { id: "b" } }] }, {}], historyId: "12" })
          : HttpResponse.json({
              history: [{ messagesAdded: [{ message: { id: "a" } }, { message: { id: "b" } }] }],
              nextPageToken: "p2",
              historyId: "11",
            });
      }),
    );
    expect(await gmailHistory("tok", "10")).toEqual({ messageIds: ["a", "b"], historyId: "12" });
    expect(asked).toEqual([
      "startHistoryId=10&historyTypes=messageAdded",
      "startHistoryId=10&historyTypes=messageAdded&pageToken=p2",
    ]);
    expect(await gmailHistory("tok", "10")).toBeDefined();
  });

  it("says when the history is gone, and passes on other failures", async () => {
    expect(await gmailHistory("tok", "10")).toEqual({ messageIds: [], historyId: "1000" });
    server.use(http.get(`${API}/history`, () => new HttpResponse(null, { status: 404 })));
    expect(await gmailHistory("tok", "10")).toBeUndefined();
    server.use(http.get(`${API}/history`, () => new HttpResponse(null, { status: 500 })));
    await expect(gmailHistory("tok", "10")).rejects.toThrow("Gmail answered 500");
    server.use(http.get(`${API}/history`, () => HttpResponse.json({}, { status: 403 })));
    await expect(gmailHistory("tok", "10")).rejects.toThrow(/^Gmail answered 403 for \/history$/);
    server.use(http.get(`${API}/history`, () => HttpResponse.json({ error: {} }, { status: 403 })));
    await expect(gmailHistory("tok", "10")).rejects.toThrow(/^Gmail answered 403 for \/history$/);
    server.use(
      http.get(`${API}/history`, () =>
        HttpResponse.json({ error: { message: "User-rate limit exceeded" } }, { status: 429 }),
      ),
    );
    await expect(gmailHistory("tok", "10")).rejects.toThrow(
      "Gmail answered 429 for /history: User-rate limit exceeded",
    );
  });

  it("fetches only the headers asked for, by lowercased name", async () => {
    let asked = "";
    server.use(
      http.get(`${API}/messages/m1`, ({ request }) => {
        asked = new URL(request.url).search;
        return HttpResponse.json({
          id: "m1",
          threadId: "t1",
          labelIds: ["INBOX"],
          internalDate: "1793000000000",
          payload: { headers: [{ name: "In-Reply-To", value: "<x@pauseai.uk>" }] },
        });
      }),
    );
    expect(await gmailMessageHeaders("tok", "m1", ["In-Reply-To", "From"])).toEqual({
      id: "m1",
      threadId: "t1",
      labelIds: ["INBOX"],
      internalDate: "1793000000000",
      headers: new Map([["in-reply-to", "<x@pauseai.uk>"]]),
    });
    expect(asked).toBe("?format=metadata&metadataHeaders=In-Reply-To&metadataHeaders=From");
    server.use(
      http.get(`${API}/messages/m2`, () =>
        HttpResponse.json({ id: "m2", threadId: "t2", internalDate: "1", payload: {} }),
      ),
    );
    expect(await gmailMessageHeaders("tok", "m2", [])).toMatchObject({ labelIds: [], headers: new Map() });
  });

  it("fetches a whole message", async () => {
    server.use(
      http.get(`${API}/messages/m1`, () =>
        HttpResponse.json({ raw: Buffer.from("Subject: hi").toString("base64url") }),
      ),
    );
    expect((await gmailRawMessage("tok", "m1")).toString()).toBe("Subject: hi");
  });

  it("searches", async () => {
    expect(await searchGmail("tok", "from:mailer-daemon")).toEqual([]);
    let asked = "";
    server.use(
      http.get(`${API}/messages`, ({ request }) => {
        asked = new URL(request.url).search;
        return HttpResponse.json({ messages: [{ id: "a" }, { id: "b" }] });
      }),
    );
    expect(await searchGmail("tok", "newer_than:3d", 500)).toEqual(["a", "b"]);
    expect(asked).toBe("?q=newer_than%3A3d&maxResults=500");
  });

  it("sends a whole message as it is, in base64url, and with fixtures writes it to the outbox as it went", async () => {
    let raw = "";
    server.use(
      http.post(`${API}/messages/send`, async ({ request }) => {
        raw = Buffer.from(((await request.json()) as { raw: string }).raw, "base64url").toString("latin1");
        return HttpResponse.json({ id: "g2", threadId: "t2" });
      }),
    );
    const message = Buffer.from("From: a@example.org\r\nTo: b@example.org\r\nSubject: Hi\r\n\r\nCaf\xe9", "latin1");
    expect(await sendRawGmail("tok", message)).toEqual({ id: "g2", threadId: "t2" });
    expect(raw).toBe(message.toString("latin1"));
    const dir = mkdtempSync(join(tmpdir(), "outbox-"));
    try {
      vi.stubEnv("DATA_FIXTURES", "1");
      vi.stubEnv("OUTBOX_DIR", dir);
      await sendRawGmail("fixture-access:jo@pauseai.uk", message);
      expect(readOutbox(dir)).toMatchObject([{ To: "b@example.org", Subject: "Hi" }]);
      vi.stubEnv("OUTBOX_DIR", "");
      await sendRawGmail("fixture-access:jo@pauseai.uk", message);
      expect(readOutbox(dir)).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("finds a label by name, making it the first time, and labels, archives and trashes messages", async () => {
    const asked: { method: string; path: string; body: unknown }[] = [];
    let labels = [{ id: "INBOX", name: "Relayed", type: "system" }];
    server.use(
      http.all(`${API}/*`, async ({ request }) => {
        const path = new URL(request.url).pathname.replace("/gmail/v1/users/me", "");
        const body = request.method === "POST" ? await request.text() : "";
        asked.push({ method: request.method, path, body: body && JSON.parse(body) });
        if (path === "/labels" && request.method === "GET") return HttpResponse.json({ labels });
        if (path === "/labels") return HttpResponse.json({ id: "Label_9" });
        if (path === "/messages/gone/trash") return HttpResponse.json({}, { status: 404 });
        if (path === "/messages/broken/trash") return HttpResponse.json({}, { status: 500 });
        return HttpResponse.json({});
      }),
    );
    // A system label of the same name isn't the account's own.
    expect(await gmailLabel("tok", "Relayed")).toBe("Label_9");
    expect(asked.at(-1)).toMatchObject({ method: "POST", path: "/labels", body: { name: "Relayed" } });
    labels = [{ id: "Label_9", name: "Relayed", type: "user" }];
    expect(await gmailLabel("tok", "Relayed")).toBe("Label_9");
    server.use(http.get(`${API}/labels`, () => HttpResponse.json({ labels: [] })));
    expect(await gmailLabel("tok", "Noted")).toBe("Label_9");
    await labelGmailMessage("tok", "m1", ["Label_9"], ["INBOX", "UNREAD"]);
    expect(asked.at(-1)).toEqual({
      method: "POST",
      path: "/messages/m1/modify",
      body: { addLabelIds: ["Label_9"], removeLabelIds: ["INBOX", "UNREAD"] },
    });
    await trashGmailMessage("tok", "m1");
    await trashGmailMessage("tok", "gone");
    await expect(trashGmailMessage("tok", "broken")).rejects.toThrow(GmailError);
  });
});

it("says whose fault a failure to send is: the account's till it's fixed, passing by itself, or the email's own", () => {
  const fault = (status: number, revoked = false) => new GmailError("Refused", status, revoked).sendFault;
  // Not connected or our keys not set, its token revoked, or its credentials refused.
  expect([fault(0), fault(400, true), fault(401)]).toEqual(["fix", "fix", "fix"]);
  // A sending limit, a quota of the API, and Google's own errors.
  expect([429, 403, 500, 503].map((status) => fault(status))).toEqual(["later", "later", "later", "later"]);
  // The email's own.
  expect([400, 404, 200].map((status) => fault(status))).toEqual(["message", "message", "message"]);
});

it("takes a message Gmail no longer has as gone, and passes on any other failure", () => {
  expect(unlessGone(new GmailError("Gmail answered 404 for /messages/m1", 404))).toBeUndefined();
  const broken = new GmailError("Gmail answered 500 for /messages/m1", 500);
  expect(() => unlessGone(broken)).toThrow(broken);
  expect(() => unlessGone(new Error("network"))).toThrow("network");
});

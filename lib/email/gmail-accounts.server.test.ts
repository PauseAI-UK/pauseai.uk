import { ALLIANCE_HOST, ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { footed, notifications } from "@/tests/notifications";
import { sql } from "@/tests/build";
import {
  addRow,
  addStaff,
  connectTestGmail,
  describeWithDatabase,
  TEST_GMAIL_TOKEN_KEY,
  useTestDatabase,
  addEmailSends,
} from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { GMAIL_DAILY_LIMIT, gmailAccount, gmailAccounts, gmailReadingState, sentToday } from "./gmail-accounts.server";
import { connectGmail, disconnectGmail, gmailAccess, saveHistoryId } from "./gmail-access.server";
import { decryptToken } from "./gmail-tokens.server";
import { emailCopy, emailProblems } from "./copy";
import { staffAccount } from "@/lib/problems";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";

// Google's binding as it is, with revoking a token stood in for, so one test can have it throw what Google never would.
const { revokes } = vi.hoisted(() => ({ revokes: vi.fn() }));
vi.mock("@/lib/server/outside-services/gmail.server", async (original) => {
  const real = await original<typeof import("@/lib/server/outside-services/gmail.server")>();
  revokes.mockImplementation(real.revokeGmail);
  return { ...real, revokeGmail: revokes };
});

const JO = "jo@pauseai.uk";
const TOKEN = "https://oauth2.googleapis.com/token";
const REVOKE = "https://oauth2.googleapis.com/revoke";

beforeEach(() => {
  vi.stubEnv("GOOGLE_CLIENT_ID", "id");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
  vi.stubEnv("GMAIL_TOKEN_KEY", TEST_GMAIL_TOKEN_KEY);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const audit = () => query("SELECT actor, action, details FROM audit_log ORDER BY id");

/** A send from `sender`, `ago` back. */
const sendFrom = (sender: string, ago: string, outcome = "sent") =>
  addEmailSends({
    address: "p@example.org",
    outcome,
    message_id: outcome === "sent" ? sql("gen_random_uuid()::text") : null,
    provider: "gmail",
    sender,
    at: sql(`now() - interval '${ago}'`),
  });

describeWithDatabase("connected Gmail accounts", () => {
  useTestDatabase();

  it("connects a staff member's own Gmail, keeping the token encrypted, read from now on", async () => {
    await addStaff(JO);
    expect(await connectGmail("Jo@pauseai.uk", "fixture:jo@pauseai.uk", "https://pauseai.uk/cb")).toEqual({
      connected: true,
    });
    const [row] = await query<{ token: Buffer; historyId: string }>(
      `SELECT token, history_id AS "historyId" FROM gmail_connections WHERE email = $1`,
      [JO],
    );
    expect(decryptToken(row.token)).toBe("fixture-refresh:jo@pauseai.uk");
    expect(row.historyId).toBe("1000");
    // With the name it sends as, which the fixture Google makes from its address.
    expect((await gmailAccounts()).map((one) => one.name)).toEqual(["Jo"]);
    expect(await audit()).toEqual([{ actor: "Jo@pauseai.uk", action: "connect gmail", details: { email: JO } }]);
    expect(await gmailAccess(JO)).toBe("fixture-access:jo@pauseai.uk");
  });

  it("refuses another account than their own, and lets go of its token", async () => {
    await addStaff(JO);
    let revoked = "";
    server.use(
      http.post(REVOKE, ({ request }) => {
        revoked = new URL(request.url).searchParams.get("token")!;
        return HttpResponse.json({});
      }),
    );
    expect(await connectGmail(JO, "fixture:sam@gmail.com", "https://pauseai.uk/cb")).toEqual({
      connected: false,
      reason: "other-account",
    });
    expect(revoked).toBe("fixture-refresh:sam@gmail.com");
    expect(await gmailAccounts()).toEqual([]);
  });

  it("connects a mailbox at its own organisation's domain alone, where only that organisation sees it", async () => {
    const hello = `hello@${ALLIANCE_HOST}`;
    await addStaff(JO);
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      await addStaff(JO);
      await addStaff(hello);
      // A pauseai.uk account working at March to Freeze AI can't connect its mailbox there.
      await expect(connectGmail(JO, "fixture:jo@pauseai.uk", `${ALLIANCE_ORIGIN}/cb`)).rejects.toThrow(
        "Not a mailbox at this organisation's own domain",
      );
      expect(await connectGmail(hello, `fixture:hello@${ALLIANCE_HOST}`, `${ALLIANCE_ORIGIN}/cb`)).toEqual({
        connected: true,
      });
      expect((await gmailAccounts()).map((one) => one.email)).toEqual([hello]);
    });
    expect(await gmailAccounts()).toEqual([]);
    // Nor one of March to Freeze AI's at PauseAI UK.
    await addStaff(hello);
    await expect(connectGmail(hello, `fixture:hello@${ALLIANCE_HOST}`, "https://pauseai.uk/cb")).rejects.toThrow(
      "Not a mailbox at this organisation's own domain",
    );
    // And the table holds a mailbox at one organisation, whatever the code does.
    await expect(
      query("INSERT INTO gmail_connections (email, token, history_id) VALUES ($1, 'x', '1')", [hello]),
    ).rejects.toThrow(/gmail_connections_email_key/);
  });

  it("lists the connected accounts with what each has sent in the last day, and what's left", async () => {
    await connectTestGmail(JO);
    await connectTestGmail("al@pauseai.uk");
    await addRow("staff_accounts", { email: "samuel.whitlock@pauseai.uk" });
    await sendFrom(JO, "1 hour");
    await sendFrom(JO, "2 hours");
    await sendFrom(JO, "2 hours", "failed");
    await sendFrom(JO, "25 hours");
    expect(await gmailAccounts()).toEqual([
      { email: "al@pauseai.uk", name: "", connectedAt: expect.any(Date), sentToday: 0, remaining: GMAIL_DAILY_LIMIT },
      { email: JO, name: "", connectedAt: expect.any(Date), sentToday: 2, remaining: GMAIL_DAILY_LIMIT - 2 },
    ]);
    expect(await gmailAccount("JO@pauseai.uk")).toMatchObject({ email: JO });
    expect(await gmailAccount("samuel.whitlock@pauseai.uk")).toBeUndefined();
    expect(await sentToday(JO)).toBe(2);
    expect(await sentToday("samuel.whitlock@pauseai.uk")).toBe(0);
  });

  it("has none left past the limit", async () => {
    await connectTestGmail(JO);
    await query(
      `WITH sent AS (INSERT INTO sends (purpose, address, outcome, message_id, provider, went_as)
         SELECT 'mailing', 'p@example.org', 'sent', 'm' || n, 'gmail', 'email' FROM generate_series(1, $2) n
         RETURNING id, provider)
       INSERT INTO email_sends (send_id, provider, sender) SELECT id, provider, $1 FROM sent`,
      [JO, GMAIL_DAILY_LIMIT + 1],
    );
    expect(await gmailAccount(JO)).toMatchObject({ remaining: 0 });
  });

  it("disconnects: tells Google, forgets the token, and logs it", async () => {
    await connectTestGmail(JO);
    let revoked = "";
    server.use(
      http.post(REVOKE, ({ request }) => {
        revoked = new URL(request.url).searchParams.get("token")!;
        return HttpResponse.json({});
      }),
    );
    expect(await disconnectGmail(JO, "al@pauseai.uk")).toBe(true);
    expect(revoked).toBe("fixture-refresh:jo@pauseai.uk");
    expect(await gmailAccounts()).toEqual([]);
    expect(await audit()).toEqual([
      { actor: "al@pauseai.uk", action: "disconnect gmail", details: { email: JO, why: "disconnected" } },
    ]);
    expect(await disconnectGmail(JO, JO)).toBe(false);
  });

  it("disconnects even when Google won't revoke, and says so in the log", async () => {
    await connectTestGmail(JO);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(http.post(REVOKE, () => new HttpResponse(null, { status: 500 })));
    expect(await disconnectGmail(JO, JO)).toBe(true);
    await vi.waitFor(() =>
      expect(error).toHaveBeenCalledWith(
        emailProblems.tokenNotRevoked({ account: staffAccount(JO) }).what,
        expect.any(String),
      ),
    );
    expect(await gmailAccounts()).toEqual([]);
  });

  it("throws on anything else going wrong while telling Google, which is a bug of ours, not Google failing", async () => {
    await connectTestGmail(JO);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const thrown = new TypeError("token is undefined");
    revokes.mockRejectedValueOnce(thrown);
    await expect(disconnectGmail(JO, JO)).rejects.toBe(thrown);
    expect(error).not.toHaveBeenCalled();
    expect(await gmailAccounts()).toEqual([]);
  });

  it("keeps an access token until a minute before it expires", async () => {
    await connectTestGmail(JO);
    let asked = 0;
    server.use(
      http.post(TOKEN, () => {
        asked++;
        return HttpResponse.json({ access_token: `a${asked}`, expires_in: asked === 1 ? 30 : 3600 });
      }),
    );
    expect(await gmailAccess(JO)).toBe("a1");
    expect(await gmailAccess(JO)).toBe("a2");
    expect(await gmailAccess(JO)).toBe("a2");
  });

  it("disconnects an account whose access Google has revoked, telling staff once, and refuses one not connected", async () => {
    const sent = await notifications();
    await connectTestGmail("al@pauseai.uk");
    server.use(http.post(TOKEN, () => HttpResponse.json({ error: "invalid_grant" }, { status: 400 })));
    await expect(gmailAccess("al@pauseai.uk")).rejects.toMatchObject({ revoked: true });
    const words = emailCopy.gmailDisconnected;
    expect(sent.map((email) => [email.Subject, email.TextBody])).toEqual([
      [
        words.title("al@pauseai.uk"),
        footed(`${words.detail(false)}\n\n${words.action("al@pauseai.uk")}: https://pauseai.uk/staff/me`),
      ],
    ]);
    expect(await gmailAccounts()).toEqual([]);
    expect(await audit()).toEqual([
      { actor: "google", action: "disconnect gmail", details: { email: "al@pauseai.uk", why: "access revoked" } },
    ]);
    await expect(gmailAccess("al@pauseai.uk")).rejects.toThrow("isn't connected");
    await expect(gmailAccess("nobody@pauseai.uk")).rejects.toThrow("isn't connected");
    // Two reads at once, both refused, Google answering neither until both have asked: staff are told once.
    await connectTestGmail("bo@pauseai.uk");
    let asked = 0;
    let bothAsked = () => {};
    const both = new Promise<void>((done) => (bothAsked = done));
    server.use(
      http.post(TOKEN, async () => {
        if (++asked === 2) bothAsked();
        await both;
        return HttpResponse.json({ error: "invalid_grant" }, { status: 400 });
      }),
    );
    await Promise.allSettled([gmailAccess("bo@pauseai.uk"), gmailAccess("bo@pauseai.uk")]);
    expect(asked).toBe(2);
    expect(sent).toHaveLength(2);
  });

  it("tells staff when it's the letters inbox that's disconnected", async () => {
    const sent = await notifications();
    vi.stubEnv("LETTERS_INBOX", "letters@pauseai.uk");
    await connectTestGmail("letters@pauseai.uk");
    server.use(http.post(TOKEN, () => HttpResponse.json({ error: "invalid_grant" }, { status: 400 })));
    await expect(gmailAccess("letters@pauseai.uk")).rejects.toMatchObject({ revoked: true });
    expect(sent[0].TextBody).toContain(emailCopy.gmailDisconnected.detail(true));
  });

  it("passes on any other failure to get a token, and stays connected", async () => {
    await connectTestGmail("al@pauseai.uk");
    server.use(http.post(TOKEN, () => new HttpResponse(null, { status: 503 })));
    await expect(gmailAccess("al@pauseai.uk")).rejects.toMatchObject({ revoked: false });
    expect(await gmailAccounts()).toHaveLength(1);
  });

  it("keeps where reading each account got to", async () => {
    await connectTestGmail(JO, "5");
    await addRow("staff_accounts", { email: "samuel.whitlock@pauseai.uk" });
    await saveHistoryId(JO, "9");
    await saveHistoryId("samuel.whitlock@pauseai.uk", "9");
    expect(await gmailReadingState()).toEqual([{ email: JO, historyId: "9" }]);
  });
});

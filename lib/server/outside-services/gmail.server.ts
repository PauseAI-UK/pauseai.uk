import "server-only";
import { z } from "zod";
import { config } from "@/lib/server/config.server";
import { saveRawToOutbox, saveToOutbox } from "@/lib/server/fixtures/outbox";
import { flowDatabase } from "../flow-database.server";
import { toMime, type MimeEmail } from "../mime.server";
import { decodedText, messageIds } from "@/lib/email-parsing/mime.server";
import { googleFake } from "@/lib/server/fixtures/fakes/google";
import { type Ask, OutsideBinding } from "./outside-binding.server";
import { orFallback } from "./fallback.server";
import {
  type FailureKind,
  kindOfStatus,
  OutsideFailure,
  retryAfterOf,
  type SendFault,
  type Shape,
  shaped,
} from "./outside-failure.server";
import { parseJsonIfAny, readJsonIfAny } from "../json.server";
import { gmailProblems } from "@/lib/server/outside-services/gmail-copy";

// The only file that talks to Google: logging staff in with their Google
// account, the OAuth consent that connects a staff member's Gmail, and the
// Gmail API, over HTTP as its binding,
// not Google's SDK, which makes its own requests. The consent screen is the
// Google Cloud project's, Internal, so only pauseai.uk accounts can grant
// it. GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are its OAuth client's.
//
// With DATA_FIXTURES=1, consent comes straight back to the site, and every
// call is answered by lib/server/fixtures/fakes/google.ts, which knows the
// account from its token.

const CONSENT_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const USERINFO = "https://openidconnect.googleapis.com/v1/userinfo";

/**
 * The gap to keep between two sends from one account, in ms. Gmail allows
 * each account 6,000 quota units a minute
 * (https://developers.google.com/workspace/gmail/api/reference/quota), and
 * an email costs 120: 100 to send it and 20 to ask its Message-ID (`send()`
 * in lib/email/email.server.ts). 1.3s apart is 46 a minute, 5,520 units,
 * which leaves room for reading the account's mail.
 */
export const GMAIL_SEND_GAP_MS = 1300;

/** What the site asks for: to send as the account, and to read it (it reads only replies to our letters, bounces and, while the account keeps them, threads with politicians). */
const GMAIL_SCOPES = [
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
  // The account's name, for when its address sends as none of its own.
  "https://www.googleapis.com/auth/userinfo.profile",
];

/**
 * What the letters inbox asks for besides: to label, archive and trash its
 * messages (https://developers.google.com/gmail/api/auth/scopes), which
 * reading sorts and erasure clears. Not to delete them at once, which would
 * need full access to the mailbox.
 */
const LETTERS_INBOX_SCOPES = ["https://www.googleapis.com/auth/gmail.modify"];

/**
 * Whose fault a failure of Google's is, for an email Gmail was asked to
 * send (SendFault), from the statuses its docs give
 * (https://developers.google.com/workspace/gmail/api/guides/handle-errors).
 * Till someone fixes it: the account isn't connected or our keys aren't
 * set, so there's no status, its token is revoked, or its credentials are
 * refused (401). Passing by itself: a sending limit (429), Google's own
 * errors (500 and up), and a 403, which is a quota or rate of the API,
 * or the account's domain not allowing the app, which the status alone
 * doesn't tell from those. Any other answer is about the email.
 */
function sendFaultOf(status: number, revoked: boolean): SendFault {
  if (revoked || status === 0 || status === 401) return "fix";
  return status === 403 || status === 429 || status >= 500 ? "later" : "message";
}

/**
 * Google or Gmail failing. With no status, nothing was asked, as the
 * account isn't connected or the site's own keys aren't set, which is
 * unauthorised, as a revoked token is.
 */
export class GmailError extends OutsideFailure {
  /** Google no longer accepts the refresh token: it was revoked, or the account's access removed. */
  readonly revoked: boolean;
  /** Whose fault it is, when it's a failure to send an email. */
  readonly sendFault: SendFault;
  constructor(
    message: string,
    status: number,
    revoked = false,
    details: { kind?: FailureKind; said?: string; retryAfter?: number } = {},
  ) {
    const kind = details.kind ?? (revoked || status === 0 ? "unauthorised" : kindOfStatus(status));
    super("gmail", kind, { status, message, said: details.said, retryAfter: details.retryAfter });
    this.revoked = revoked;
    this.sendFault = sendFaultOf(status, revoked);
  }
}

/** What Google says of a token it won't give: OAuth's code. */
const TOKEN_REFUSAL = z.object({ error: z.string() });

/** What Google says of a call to one of its APIs it refuses. */
const API_REFUSAL = z.object({ error: z.object({ message: z.string() }) });

class Google extends OutsideBinding {
  readonly service = "gmail";
  readonly hosts = ["oauth2.googleapis.com", "gmail.googleapis.com", "openidconnect.googleapis.com"];
  readonly fake = googleFake;
  /** The OAuth client's secret, which a fixture build, whose Google is the fake, doesn't need. */
  readonly keyFrom = {
    setting: "GOOGLE_CLIENT_SECRET",
    read: () => config.googleClientSecret ?? (config.fixtures ? "fixture" : undefined),
  };

  /**
   * Google refusing what was asked at `url`: a token it no longer accepts,
   * a token it won't revoke, or the Gmail API's refusal, with Google's own
   * words, which say which limit it was.
   */
  override async refusal(res: Response, url: string, { asked }: Ask): Promise<GmailError> {
    const body = await readJsonIfAny(res);
    const retryAfter = retryAfterOf(res);
    if (url === TOKEN_URL) {
      return new GmailError(
        `Google refused the token request: ${res.status} ${TOKEN_REFUSAL.safeParse(body).data?.error ?? ""}`.trim(),
        res.status,
        TOKEN_REFUSAL.safeParse(body).data?.error === "invalid_grant",
        { retryAfter },
      );
    }
    if (url.startsWith(REVOKE_URL))
      return new GmailError(`Google refused to revoke the token: ${res.status}`, res.status);
    const said = API_REFUSAL.safeParse(body).data?.error.message;
    // Past its limit a minute Gmail answers 429, or 403 with words naming the quota or the rate.
    const limited = res.status === 429 || (res.status === 403 && /quota|rate/i.test(said ?? ""));
    return new GmailError(`Gmail answered ${res.status} for ${asked}${said ? `: ${said}` : ""}`, res.status, false, {
      said,
      retryAfter,
      ...(limited && { kind: "rate-limited" as const }),
    });
  }

  override notSet(): GmailError {
    return new GmailError("GOOGLE_CLIENT_SECRET isn't set", 0);
  }
}

const google = new Google();

/** The OAuth client's ID, which a fixture build, whose Google is the fake, doesn't need. */
function clientId(): string {
  const id = config.googleClientId ?? (config.fixtures ? "fixture" : "");
  if (!id) throw new GmailError("GOOGLE_CLIENT_ID isn't set", 0);
  return id;
}

/**
 * Where to send a staff member to let the site use their Gmail: Google's
 * consent screen, for `account`, which comes back to `redirectUri` with a
 * code and `state`. With fixtures, straight back, with a code naming the
 * account.
 */
export function gmailConsentUrl(account: string, redirectUri: string, state: string, lettersInbox = false): string {
  if (config.fixtures) {
    return `${redirectUri}?${new URLSearchParams({ code: `fixture:${account}`, state })}`;
  }
  return `${CONSENT_URL}?${new URLSearchParams({
    client_id: clientId(),
    redirect_uri: redirectUri,
    response_type: "code",
    scope: [...GMAIL_SCOPES, ...(lettersInbox ? LETTERS_INBOX_SCOPES : [])].join(" "),
    // A refresh token, every time, so connecting again replaces a lost one.
    access_type: "offline",
    prompt: "consent",
    login_hint: account,
    state,
  })}`;
}

/** What logging in asks Google for: the account's address, and its name, kept on the staff account. */
const LOGIN_SCOPES = ["openid", "email", "profile"];

/**
 * Where to send someone logging in: Google's page to choose their account,
 * among those of `domains`, the organisation's staffDomains, which comes back
 * to `redirectUri` with a code and `state`. With fixtures, straight back,
 * with a code naming `fixtureAccount`, the account the fixture's browser is
 * signed in to.
 */
export function googleLoginUrl(
  redirectUri: string,
  state: string,
  domains: readonly string[],
  fixtureAccount = "staff@pauseai.uk",
): string {
  if (config.fixtures) {
    return `${redirectUri}?${new URLSearchParams({ code: `fixture:${fixtureAccount}`, state })}`;
  }
  return `${CONSENT_URL}?${new URLSearchParams({
    client_id: clientId(),
    redirect_uri: redirectUri,
    response_type: "code",
    scope: LOGIN_SCOPES.join(" "),
    // Google lists only the Workspace's accounts at the domain, or with more than one, any of its domains'
    // (https://developers.google.com/identity/openid-connect/openid-connect#hd-param).
    hd: domains.length === 1 ? domains[0] : "*",
    prompt: "select_account",
    state,
  })}`;
}

/** What an ID token says of its account (https://developers.google.com/identity/openid-connect/openid-connect#an-id-tokens-payload). */
const CLAIMS = z.object({
  email: z.string(),
  email_verified: z.boolean(),
  /** None for an account with no name. */
  name: z.string().optional(),
});

/**
 * The account someone chose on Google's page, from the code it came back
 * with: its address, if Google says it's verified, in lower case, and its
 * name, empty if Google gave none. Google's
 * ID token comes straight from Google over HTTPS, so its claims are trusted
 * without checking its signature
 * (https://developers.google.com/identity/openid-connect/openid-connect#obtainuserinfo).
 */
export async function googleLoginAccount(
  code: string,
  redirectUri: string,
): Promise<{ email: string; name: string } | undefined> {
  const { id_token } = await tokenRequest(z.object({ id_token: z.string() }), {
    code,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
  const payload = Buffer.from(id_token.split(".")[1] ?? "", "base64url").toString();
  const claims = shaped("gmail", CLAIMS, parseJsonIfAny(payload), { asked: "the ID token" });
  return claims.email_verified ? { email: claims.email.toLowerCase(), name: claims.name?.trim() ?? "" } : undefined;
}

/** What Google's token endpoint answers to `params`, of `shape`. */
async function tokenRequest<T>(shape: Shape<T>, params: Record<string, string>): Promise<T> {
  const id = clientId();
  const res = await google.ask(TOKEN_URL, {
    method: "POST",
    // Asked again, Google gives another token, which does no harm.
    repeat: "reads",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, client_id: id, client_secret: await google.key() }).toString(),
  });
  return google.json(res, shape, "/token");
}

/** Trades the code consent came back with for a refresh token. */
export async function exchangeGmailCode(code: string, redirectUri: string): Promise<string> {
  const { refresh_token } = await tokenRequest(z.object({ refresh_token: z.string() }), {
    code,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
  return refresh_token;
}

/** An access token, good for an hour, from a refresh token, and how many seconds it lasts. */
export async function gmailAccessToken(refreshToken: string): Promise<{ token: string; expiresIn: number }> {
  const data = await tokenRequest(z.object({ access_token: z.string(), expires_in: z.number() }), {
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  return { token: data.access_token, expiresIn: data.expires_in };
}

/** Tells Google the site no longer wants the token. A token Google had already dropped is no matter. */
export async function revokeGmail(refreshToken: string): Promise<void> {
  await google.ask(`${REVOKE_URL}?${new URLSearchParams({ token: refreshToken })}`, {
    method: "POST",
    // A token revoked again is still revoked.
    repeat: "same-result",
    answers: [400],
  });
}

/** What the Gmail API answers at `path`, of `shape`, asked as `init` says. */
async function api<T>(accessToken: string, path: string, shape: Shape<T>, init: Ask = {}): Promise<T> {
  const asked = path.split("?")[0];
  const res = await google.ask(`${API}${path}`, {
    ...init,
    asked,
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json", ...init.headers },
    cache: "no-store",
  });
  return google.json(res, shape, asked);
}

/** The account's address, and its mailbox's history ID now. */
export async function gmailProfile(accessToken: string): Promise<{ emailAddress: string; historyId: string }> {
  return api(accessToken, "/profile", z.object({ emailAddress: z.string(), historyId: z.string() }));
}

/** The addresses an account can send as (https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.settings.sendAs). */
const SEND_AS = z.object({
  sendAs: z.array(
    z.object({
      /** Gmail leaves out a field that's false. */
      isPrimary: z.boolean().optional(),
      /** None for an address with no name of its own. */
      displayName: z.string().optional(),
    }),
  ),
});

/** The Google account's profile, as far as we read it. */
const PROFILE = z.object({
  /** None for an account with no name. */
  name: z.string().optional(),
});

/**
 * The name the account's mail goes out under: its primary "Send mail as"
 * address's, or with none of its own, the Google account's, which Gmail
 * uses then. Empty if neither is known, as for a token given before the
 * site asked to see the account's name.
 */
export async function gmailSendName(accessToken: string): Promise<string> {
  const { sendAs } = await api(accessToken, "/settings/sendAs", SEND_AS);
  const own = sendAs.find((address) => address.isPrimary)?.displayName;
  if (own) return own;
  // A token given before the site asked to see the account's name is refused it.
  const unseen = [401, 403];
  const res = await google.ask(USERINFO, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    cache: "no-store",
    answers: unseen,
  });
  return unseen.includes(res.status) ? "" : ((await google.json(res, PROFILE, "the account's profile")).name ?? "");
}

/** What Gmail says of an email it sent. */
const SENT = z.object({ id: z.string(), threadId: z.string() });

/**
 * Sends an email as the account: Gmail sends it from the account's own
 * address, and keeps it in Sent. With `threadId`, it joins that thread, as
 * Gmail asks of a reply, besides its In-Reply-To, References and subject
 * ([threads](https://developers.google.com/workspace/gmail/api/guides/threads)).
 * Returns Gmail's ID for it and its thread. With fixtures, it's written to the outbox too (lib/server/fixtures/outbox.ts).
 */
export async function sendGmail(
  accessToken: string,
  email: MimeEmail,
  threadId?: string,
): Promise<{ id: string; threadId: string }> {
  const outbox = config.outboxDir;
  if (config.fixtures && outbox) saveToOutbox(outbox, { ...email, Tag: "gmail" }, await flowDatabase());
  return api(accessToken, "/messages/send", SENT, {
    method: "POST",
    repeat: "once",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(toMime(email), "utf8").toString("base64url"), threadId }),
  });
}

/**
 * Sends a whole MIME message as the account, as it is: a relay, whose body
 * is another's, byte for byte (lib/server/mime.server.ts, relayMime). With
 * fixtures, it's written to the outbox too. Returns Gmail's IDs for it.
 */
export async function sendRawGmail(accessToken: string, raw: Buffer): Promise<{ id: string; threadId: string }> {
  const outbox = config.outboxDir;
  if (config.fixtures && outbox) saveRawToOutbox(outbox, raw, await flowDatabase());
  return api(accessToken, "/messages/send", SENT, {
    method: "POST",
    repeat: "once",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw: raw.toString("base64url") }),
  });
}

/** An account's labels: every one has Gmail's own, such as INBOX. */
const LABELS = z.object({ labels: z.array(z.object({ id: z.string(), name: z.string(), type: z.string() })) });

/** The account's labels of its own, by name, with their IDs. */
async function userLabels(accessToken: string): Promise<Map<string, string>> {
  const { labels } = await api(accessToken, "/labels", LABELS);
  return new Map(labels.filter((l) => l.type !== "system").map((l) => [l.name, l.id]));
}

/** The ID of the account's label `name`, made if it has none yet. */
export async function gmailLabel(accessToken: string, name: string): Promise<string> {
  const existing = (await userLabels(accessToken)).get(name);
  if (existing) return existing;
  const made = await api(accessToken, "/labels", z.object({ id: z.string() }), {
    method: "POST",
    // A second label of the same name is refused.
    repeat: "once",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, labelListVisibility: "labelShow", messageListVisibility: "show" }),
  });
  return made.id;
}

/** Adds and takes away a message's labels: INBOX to archive it, UNREAD to mark it read. */
export async function labelGmailMessage(
  accessToken: string,
  id: string,
  add: string[],
  remove: string[],
): Promise<void> {
  await api(accessToken, `/messages/${id}/modify`, z.object({}), {
    method: "POST",
    repeat: "same-result",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ addLabelIds: add, removeLabelIds: remove }),
  });
}

/**
 * For a .catch() on fetching a message: undefined if Gmail no longer has it
 * (404), as when it was deleted between the history listing it and the
 * fetch; any other failure thrown on.
 */
export function unlessGone(error: unknown): undefined {
  if (error instanceof GmailError && error.status === 404) return undefined;
  throw error;
}

/** Moves a message to Trash, which Gmail empties after 30 days. One already gone is no matter. */
export async function trashGmailMessage(accessToken: string, id: string): Promise<void> {
  try {
    await api(accessToken, `/messages/${id}/trash`, z.object({}), { method: "POST", repeat: "same-result" });
  } catch (error) {
    if (!(error instanceof GmailError && error.status === 404)) throw error;
  }
}

/** A page of what changed in a mailbox (https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.history/list). */
const HISTORY = z.object({
  history: z
    .array(
      z.object({
        /** None for a change that added no message. */
        messagesAdded: z.array(z.object({ message: z.object({ id: z.string() }) })).optional(),
      }),
    )
    /** Gmail leaves out a list that's empty. */
    .optional(),
  /** None on the last page. */
  nextPageToken: z.string().optional(),
  historyId: z.string(),
});

/**
 * The messages added to the mailbox since `startHistoryId`, and its history
 * ID now; undefined when Gmail no longer has history that old (404), so the
 * caller starts again from now.
 */
export async function gmailHistory(
  accessToken: string,
  startHistoryId: string,
): Promise<{ messageIds: string[]; historyId: string } | undefined> {
  const ids: string[] = [];
  let pageToken: string | undefined;
  let historyId = startHistoryId;
  do {
    const params = new URLSearchParams({ startHistoryId, historyTypes: "messageAdded" });
    if (pageToken) params.set("pageToken", pageToken);
    let page: z.infer<typeof HISTORY>;
    try {
      page = await api(accessToken, `/history?${params}`, HISTORY);
    } catch (error) {
      if (error instanceof GmailError && error.status === 404) return undefined;
      throw error;
    }
    for (const record of page.history ?? []) ids.push(...(record.messagesAdded ?? []).map((added) => added.message.id));
    pageToken = page.nextPageToken;
    historyId = page.historyId;
  } while (pageToken);
  return { messageIds: [...new Set(ids)], historyId };
}

/** A message's IDs, labels and when it arrived, and the headers asked for, by lowercased name. */
export type GmailMessageHeaders = {
  id: string;
  threadId: string;
  labelIds: string[];
  internalDate: string;
  headers: Map<string, string>;
};

const HEADERS = z.array(z.object({ name: z.string(), value: z.string() }));

/** A part of a message, which can hold parts of its own (https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages). */
const PART = z.object({
  // Gmail leaves out what a part hasn't got, and what the format asked for leaves out.
  mimeType: z.string().optional(),
  filename: z.string().optional(),
  body: z.object({ data: z.string().optional() }).optional(),
  headers: HEADERS.optional(),
  get parts() {
    /** None for a part that holds no others. */
    return z.array(PART).optional();
  },
});
type GmailPart = z.infer<typeof PART>;

/** A message, as far as we read it, its content as its top part. */
const MESSAGE = z.object({
  id: z.string(),
  threadId: z.string(),
  /** None for a message with no labels, as an archived one that's been read. */
  labelIds: z.array(z.string()).optional(),
  internalDate: z.string(),
  payload: PART,
});

/** Only the `names` headers of a message, and its IDs and labels, without its content. */
export async function gmailMessageHeaders(
  accessToken: string,
  id: string,
  names: string[],
): Promise<GmailMessageHeaders> {
  const params = new URLSearchParams({ format: "metadata" });
  for (const name of names) params.append("metadataHeaders", name);
  const message = await api(accessToken, `/messages/${id}?${params}`, MESSAGE);
  return {
    id: message.id,
    threadId: message.threadId,
    labelIds: message.labelIds ?? [],
    internalDate: message.internalDate,
    headers: new Map((message.payload.headers ?? []).map((h) => [h.name.toLowerCase(), h.value])),
  };
}

/**
 * The Message-ID a message went with, as Gmail has it, as Gmail can send
 * an email with one of its own in place of ours; undefined if Gmail can't
 * say, as the email has gone all the same.
 */
export async function gmailMessageId(accessToken: string, id: string): Promise<string | undefined> {
  return orFallback(gmailProblems.messageIdUnknown(), undefined, async () => {
    const message = await gmailMessageHeaders(accessToken, id, ["Message-ID"]);
    return messageIds(message.headers.get("message-id"))[0];
  });
}

/** A whole message, as it arrived. */
export async function gmailRawMessage(accessToken: string, id: string): Promise<Buffer> {
  const message = await api(accessToken, `/messages/${id}?format=raw`, z.object({ raw: z.string() }));
  return Buffer.from(message.raw, "base64url");
}

/** A message's headers and text parts, without its attachments, which `format=full` leaves out; the names of those. */
export type GmailFullMessage = GmailMessageHeaders & { plain: string; html: string; files: string[] };

/** A message's headers and its text, as the API gives them without its attachments. */
export async function gmailFullMessage(accessToken: string, id: string): Promise<GmailFullMessage> {
  const message = await api(accessToken, `/messages/${id}?format=full`, MESSAGE);
  const found: { plain: string; html: string; files: string[] } = { plain: "", html: "", files: [] };
  const walk = (part: GmailPart) => {
    const contentType = part.headers?.find((header) => header.name.toLowerCase() === "content-type")?.value;
    const text = part.body?.data ? decodedText(Buffer.from(part.body.data, "base64url"), contentType) : "";
    if (part.filename) found.files.push(part.filename);
    else if (part.mimeType === "text/plain") found.plain += text;
    else if (part.mimeType === "text/html") found.html += text;
    (part.parts ?? []).forEach(walk);
  };
  walk(message.payload);
  return {
    id: message.id,
    threadId: message.threadId,
    labelIds: message.labelIds ?? [],
    internalDate: message.internalDate,
    headers: new Map((message.payload.headers ?? []).map((h) => [h.name.toLowerCase(), h.value])),
    ...found,
  };
}

/** The messages of a thread or a search, by their IDs. */
const MESSAGE_LIST = z.object({
  /** Gmail leaves out a list that's empty. */
  messages: z.array(z.object({ id: z.string() })).optional(),
});

/** The IDs of every message in a thread. */
export async function gmailThreadMessageIds(accessToken: string, threadId: string): Promise<string[]> {
  const thread = await api(accessToken, `/threads/${threadId}?format=minimal`, MESSAGE_LIST);
  return (thread.messages ?? []).map((message) => message.id);
}

/** The IDs of the messages a Gmail search finds, as many as `max`. */
export async function searchGmail(accessToken: string, q: string, max = 100): Promise<string[]> {
  const page = await api(accessToken, `/messages?${new URLSearchParams({ q, maxResults: String(max) })}`, MESSAGE_LIST);
  return (page.messages ?? []).map((message) => message.id);
}

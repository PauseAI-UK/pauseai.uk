import "server-only";
import { logChange } from "@/lib/server/audit.server";
import { query } from "@/lib/server/db.server";
import { notifyDisconnected } from "./gmail-notifications.server";
import { decryptToken, encryptToken } from "./gmail-tokens.server";
import { orFallback } from "@/lib/server/outside-services/fallback.server";
import {
  exchangeGmailCode,
  gmailAccessToken,
  gmailProfile,
  gmailSendName,
  GmailError,
  revokeGmail,
} from "@/lib/server/outside-services/gmail.server";
import { emailProblems } from "./copy";
import { staffAccount } from "@/lib/problems";
import { isOwnAddress } from "@/lib/organisations";
import { currentOrganisation } from "@/lib/server/organisation.server";

// Connecting a staff member's Gmail (./gmail-accounts.server.ts), and
// using it: an access token from its refresh token, and where reading it
// got to. A Gmail whose access Google has revoked is disconnected, and
// staff told.

/** Why connecting didn't: the person consented as another Google account than their own. */
export type ConnectResult = { connected: true } | { connected: false; reason: "other-account" };

/**
 * Connects `account`'s Gmail with the code Google's consent came back with,
 * if the mailbox consented to is the account's own, and starts reading it
 * from now, for this organisation. Logs it. Throws for an account that isn't
 * at the organisation's own domain, which Your account offers no button to.
 */
export async function connectGmail(account: string, code: string, redirectUri: string): Promise<ConnectResult> {
  if (!isOwnAddress(await currentOrganisation(), account))
    throw new Error("Not a mailbox at this organisation's own domain");
  const refreshToken = await exchangeGmailCode(code, redirectUri);
  const { token } = await gmailAccessToken(refreshToken);
  const profile = await gmailProfile(token);
  if (profile.emailAddress.toLowerCase() !== account.toLowerCase()) {
    await revokeGmail(refreshToken);
    return { connected: false, reason: "other-account" };
  }
  await query(
    `INSERT INTO gmail_connections (email, token, history_id, name) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO UPDATE SET token = $2, connected_at = now(), history_id = $3, name = $4`,
    [account.toLowerCase(), encryptToken(refreshToken), profile.historyId, await gmailSendName(token)],
  );
  await logChange(account, "connect gmail", { email: account.toLowerCase() });
  return { connected: true };
}

/** Forgets `account`'s token, as `by`, and logs it. Says whether it was connected. */
async function forget(account: string, by: string, why: string): Promise<string | undefined> {
  const [row] = await query<{ token: Buffer }>("DELETE FROM gmail_connections WHERE email = $1 RETURNING token", [
    account.toLowerCase(),
  ]);
  if (!row) return undefined;
  await logChange(by, "disconnect gmail", { email: account.toLowerCase(), why });
  return decryptToken(row.token);
}

/** Disconnects `account`'s Gmail, as `by`: tells Google, then deletes the token. Says whether it was connected. */
export async function disconnectGmail(account: string, by: string): Promise<boolean> {
  const token = await forget(account, by, "disconnected");
  if (token === undefined) return false;
  await orFallback(emailProblems.tokenNotRevoked({ account: staffAccount(account) }), undefined, () =>
    revokeGmail(token),
  );
  return true;
}

/**
 * Access tokens, until a minute before they expire, by the stored refresh
 * token they came from, so connecting again starts afresh.
 */
const accessTokens = new Map<string, { token: string; until: number }>();

/**
 * An access token for a connected account. If Google no longer accepts its
 * refresh token, as when the person removed the site's access, the account
 * is disconnected, and logged so. Throws a GmailError for an account that
 * isn't connected, or that Google refused.
 */
export async function gmailAccess(account: string): Promise<string> {
  const email = account.toLowerCase();
  const [row] = await query<{ token: Buffer }>("SELECT token FROM gmail_connections WHERE email = $1", [email]);
  if (!row) throw new GmailError(`${email}'s Gmail isn't connected`, 0);
  const key = row.token.toString("base64");
  const cached = accessTokens.get(key);
  if (cached && cached.until > Date.now()) return cached.token;
  try {
    const { token, expiresIn } = await gmailAccessToken(decryptToken(row.token));
    accessTokens.set(key, { token, until: Date.now() + (expiresIn - 60) * 1000 });
    return token;
  } catch (error) {
    if (error instanceof GmailError && error.revoked) await forgetRevoked(email);
    throw error;
  }
}

/**
 * Forgets `email`'s Gmail, as Google no longer lets us use it, and, the
 * first time, opens its notification: someone has to log in as it and
 * connect it again.
 */
async function forgetRevoked(email: string): Promise<void> {
  if ((await forget(email, "google", "access revoked")) === undefined) return;
  await notifyDisconnected(email);
}

/** Keeps the name `email`'s connected Gmail now sends as, as reading it finds it. */
export async function saveGmailName(email: string, name: string): Promise<void> {
  await query("UPDATE gmail_connections SET name = $2 WHERE email = $1", [email.toLowerCase(), name]);
}

/** Where reading an account got to. */
export async function saveHistoryId(account: string, historyId: string): Promise<void> {
  await query("UPDATE gmail_connections SET history_id = $2 WHERE email = $1", [account, historyId]);
}

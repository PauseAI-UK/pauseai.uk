import "server-only";
import { config } from "@/lib/server/config.server";
import { seal, unseal } from "@/lib/server/sealed.server";

// Gmail refresh tokens, encrypted with GMAIL_TOKEN_KEY before they're
// stored (lib/server/sealed.server.ts), so a copy of the database can't read
// anyone's mail.

/** A refresh token, encrypted. */
export function encryptToken(token: string): Buffer {
  return seal(token, "GMAIL_TOKEN_KEY", config.gmailTokenKey);
}

/** A refresh token encrypted by encryptToken(). Throws if it was changed, or the key is another. */
export function decryptToken(stored: Buffer): string {
  return unseal(stored, "GMAIL_TOKEN_KEY", config.gmailTokenKey);
}

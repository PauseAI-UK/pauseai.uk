import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// A secret kept in the database encrypted, so a copy of the database, such
// as a backup, can't use it: a Gmail refresh token (GMAIL_TOKEN_KEY), or an
// organisation's key to an outside service (ORG_KEYS_KEY). AES-256-GCM: a
// fresh IV each time, and the tag proves the secret is the one stored.

const IV_BYTES = 12;
const TAG_BYTES = 16;

/** The key `name` holds, `base64`: 32 bytes, or throws. */
function keyOf(name: string, base64: string | undefined): Buffer {
  const value = Buffer.from(base64 ?? "", "base64");
  if (value.length !== 32) throw new Error(`${name} must be 32 bytes, in base64`);
  return value;
}

/** `secret`, encrypted with the key in setting `name`, whose value is `base64`: its IV, the ciphertext, then the tag. */
export function seal(secret: string, name: string, base64: string | undefined): Buffer {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", keyOf(name, base64), iv);
  const sealed = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return Buffer.concat([iv, sealed, cipher.getAuthTag()]);
}

/** A secret seal() encrypted with the same key. Throws if it was changed, or the key is another. */
export function unseal(stored: Buffer, name: string, base64: string | undefined): string {
  const decipher = createDecipheriv("aes-256-gcm", keyOf(name, base64), stored.subarray(0, IV_BYTES));
  decipher.setAuthTag(stored.subarray(stored.length - TAG_BYTES));
  return Buffer.concat([
    decipher.update(stored.subarray(IV_BYTES, stored.length - TAG_BYTES)),
    decipher.final(),
  ]).toString("utf8");
}

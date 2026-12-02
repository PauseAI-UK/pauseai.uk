// Addresses as an email's headers write them. A name is quoted because a
// comma in it, as in "Smith, Jane", would otherwise read as a second address,
// and Gmail refuses the header. lib/email-parsing/addresses.ts's named() shows
// an address on a page, unquoted, and is never a header.

/** A display name that can't break out of a header's quotes. */
export function headerName(name: string): string {
  return name.replace(/["\\\r\n<>]/g, "").trim();
}

/**
 * Who an email is from or to, as its header says: their name, made safe
 * for it and in quotes, and address, `"Smith, Jane" <jane.smith@example.com>`;
 * or the address alone, with no name or one that's nothing once made safe.
 * The MIME writer encodes a quoted name that isn't plain ASCII.
 */
export function mailbox(name: string | null | undefined, address: string): string {
  const safe = headerName(name ?? "");
  return safe ? `"${safe}" <${address}>` : address;
}

import qrcode from "qrcode-generator";

export interface QrCode {
  label: string;
  url: string;
}

export const MAX_QR_CODES = 4;

/** An email address alone, like "hello@pauseai.uk". */
const EMAIL = /^[^\s@/?#:,]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

/** What an email link can fill in besides the address. Copies go to a list of addresses, separated by commas. */
const MAILTO_FIELDS: Record<string, "text" | "addresses"> = {
  subject: "text",
  body: "text",
  cc: "addresses",
  bcc: "addresses",
};

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    // A lone "%", as in "50% off", is the volunteer's own text.
    return value;
  }
};

/**
 * The mailto link for an email address, alone or after mailto:, with any subject, body, cc and bcc after a "?", like
 * "hello@pauseai.uk?subject=Flyer request&cc=jane.smith@example.com". The subject and body may have spaces, which
 * are encoded so every phone reads them; they're decoded first, so text that's already encoded stays as it was. Null
 * for anything else, including a field a mail app wouldn't know, which is most likely a typo.
 */
function emailLink(input: string): string | null {
  const [address, ...rest] = input
    .trim()
    .replace(/^mailto:/i, "")
    .split("?");
  if (!EMAIL.test(address)) return null;
  const query = rest.join("?");
  const fields: string[] = [];
  for (const field of query.split("&")) {
    if (!field) continue;
    const [key, ...value] = field.split("=");
    const name = key.trim().toLowerCase();
    const text = decode(value.join("=")).trim();
    if (MAILTO_FIELDS[name] === "text") fields.push(`${name}=${encodeURIComponent(text)}`);
    else if (MAILTO_FIELDS[name] === "addresses" && text.split(",").every((a) => EMAIL.test(a.trim())))
      fields.push(`${name}=${text.replace(/\s/g, "")}`);
    else return null;
  }
  return `mailto:${address}${fields.length ? `?${fields.join("&")}` : ""}`;
}

/**
 * Adds https:// when a volunteer types a bare address like "pauseai.uk/london", and mailto: when they type an email
 * address like "hello@pauseai.uk" (see emailLink).
 */
export function normaliseUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const email = emailLink(trimmed);
  if (email) return email;
  if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/** How a link reads in print: "pauseai.uk/join", not "https://pauseai.uk/join/", and an email link as its address. */
export function displayLink(input: string): string {
  const url = normaliseUrl(input);
  if (!url) return "";
  if (/^mailto:/i.test(url)) return url.slice("mailto:".length).split("?")[0];
  return url
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");
}

/** Whether `input` is an email link a phone can open (see emailLink). */
export function isEmailLink(input: string): boolean {
  return emailLink(input) !== null;
}

/** Whether `input` is something a QR code can open: a web address or an email link. */
export function isQrLink(input: string): boolean {
  return isWebAddress(input) || isEmailLink(input);
}

/**
 * Whether `input` looks like a web address a phone can open: no spaces, and a host name with a dot in it, like
 * "pauseai.uk/join". Catches typos and pasted sentences before they become a code that goes nowhere.
 */
export function isWebAddress(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const { hostname, username } = new URL(normaliseUrl(trimmed));
    // A user name means something like "mailto:someone@example.com" was read as a login.
    return !username && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(hostname);
  } catch {
    return false;
  }
}

/**
 * The address a QR code should open.
 *
 * UTM tagging is switched off for now, because we have no way to read the results yet.
 * The `track` argument is kept so callers do not change, and is ignored. To bring it back,
 * restore the block below and the "Tag the links" toggles in the two tool pages.
 */
export function qrTarget(input: string, track: boolean): string {
  void track;
  return normaliseUrl(input);
  // const url = normaliseUrl(input);
  // if (!url || !track) return url;
  // const [base, hash] = url.split("#");
  // const sep = base.includes("?") ? "&" : "?";
  // return `${base}${sep}utm_source=collateral&utm_medium=qr${hash ? `#${hash}` : ""}`;
}

/** A safe download name for a code, e.g. "pauseai-uk-join". */
export function qrFilenameStem(input: string): string {
  const url = normaliseUrl(input);
  let text = url;
  try {
    const u = new URL(url);
    text = `${u.hostname}${u.pathname}`;
  } catch {
    // Keep the raw text and clean it below.
  }
  const slug = text
    .toLowerCase()
    .replace(/^www\./, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "code";
}

/** Smallest comfortable printed width in mm: at least 25, and bigger for denser codes. */
export function qrMinPrintMm(modules: number): number {
  return Math.max(QR_MIN_PRINT_MM, Math.ceil(modules * 0.55));
}

/** Smallest comfortable on-screen width in px, counting the quiet margin. */
export function qrMinScreenPx(modules: number): number {
  return Math.ceil((QR_MIN_MODULE_PX * modules) / (1 - 2 * QR_PANEL_PAD));
}

/** Codes that have an address. Empty rows are ignored. */
export function usableQrCodes(codes: QrCode[]): QrCode[] {
  return codes.filter((c) => c.url.trim()).slice(0, MAX_QR_CODES);
}

// Scannability heuristics, measured at export size.
/** Each dark/light module needs at least this many pixels on a screen. */
export const QR_MIN_MODULE_PX = 5;
/** Printed codes should be at least this wide (about 25 mm scans from arm's length). */
export const QR_MIN_PRINT_MM = 25;
/** Quiet padding inside the white panel, as a share of its size, on each side. */
export const QR_PANEL_PAD = 0.07;

/** Dark-module matrix. Uses the highest error correction so a logo can sit in the middle. */
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, "H");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

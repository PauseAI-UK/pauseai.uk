import "client-only";

// Email your MP's steps are separate pages: the lookup on the campaign's
// page, then writing the letter, its preview, and "sent". What one hands to
// the next is kept in sessionStorage, so it survives a reload or going back,
// and never goes in a URL: the lookup, then the letter as written, and once
// it's sent, only the MP's name and the letter's key.
import type { Place } from "@/lib/site-events";
import type { LetterDoc } from "@/lib/letters/format";
import type { Mp } from "@/lib/politicians/mp-lookup";
import type { MpStatuses } from "@/lib/content/pauseai-uk/email-your-mp";
import type { LetterSubmitted } from "@/lib/campaigns/email-your-mp";

// "-3" since the lookup holds the address and the MP's conditions: one saved before either is ignored.
const LOOKUP_KEY = "email-your-mp-lookup-3";
const DRAFT_KEY = "email-your-mp-draft";
const SENT_KEY = "email-your-mp-sent";

/** Who's writing to which MP, for which campaign: from "Find my MP". */
export type Lookup = {
  /** The slug of the campaign to write for. */
  campaign: string;
  name: string;
  /** The first line of their address; the postcode follows it in the letter. */
  address: string;
  postcode: string;
  /** Their email, from a link that filled the form in, to start the letter with; none when no link gave one. */
  email?: string;
  mp: Mp;
  statuses: MpStatuses;
  /** The conditions the MP meets that a campaign's letter has parts for (lib/mailings/doc.ts), to start the letter. */
  meets: string[];
  /** The campaign whose page moved on to this one, as the MP had done it. */
  movedFrom?: string;
  /** Where the postcode is, for events nearby, if known. */
  place?: Place | null;
};

export type Draft = {
  /** The slug of the campaign it's for. */
  campaign: string;
  name: string;
  postcode: string;
  mp: Mp;
  statuses: MpStatuses;
  meets: string[];
  email: string;
  address: string;
  subject: string;
  letter: LetterDoc;
  /** The hash of the draft the form began with (lib/letters/changes.ts), so the server can tell it rebuilt the same one. */
  draftHash: string;
  /** The version of the campaign's letter it began with (campaign_letters), for the server to rebuild it from. */
  campaignLetterId?: number;
  /** The hidden field only a bot fills in, passed on for the server to check. */
  nickname: string;
};

/** What the server says became of a letter it kept that didn't go at once (LetterSubmitted). */
type NotGone = NonNullable<Extract<LetterSubmitted, { ok: true }>["queued"]>;

/**
 * What the sent page says of a letter that didn't go at once, by what the
 * server said became of it: it waits in the queue, for a while ("soon") or
 * until the MP's address works ("blocked"); or its send broke off, so staff
 * check whether it reached the MP ("unconfirmed").
 */
export const SENT_LATER = {
  not_connected: "soon",
  daily_limit: "soon",
  failed: "soon",
  blocked: "blocked",
  "may-have-gone": "unconfirmed",
} as const satisfies Record<NotGone, string>;

/**
 * The letter just sent: to whom, what the page says of it if it didn't go
 * at once (SENT_LATER), and the key the page asks the server about it by
 * (lib/campaigns/thank-you.server.ts).
 */
export type Sent = { campaign: string; mpName: string; queued?: (typeof SENT_LATER)[NotGone]; writerKey?: string };

function save(key: string, value: unknown): boolean {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** What's kept under `key`, if it's for `campaign`, or for any if none is given. */
function read<T extends { campaign: string }>(key: string, campaign?: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    const value: T | null = raw ? JSON.parse(raw) : null;
    return campaign === undefined || value?.campaign === campaign ? value : null;
  } catch {
    return null;
  }
}

/**
 * A new lookup, which starts a new letter: any draft goes. False if the
 * browser won't store it, so there's no page to write the letter on.
 */
export function saveLookup(lookup: Lookup): boolean {
  if (!save(LOOKUP_KEY, lookup)) return false;
  sessionStorage.removeItem(DRAFT_KEY);
  return true;
}

/** The latest lookup, for this campaign or, without one, for any. Left in place, so a reload or going back finds it again. */
export function readLookup(campaign?: string): Lookup | null {
  return read<Lookup>(LOOKUP_KEY, campaign);
}

/** False if the browser won't store it, so there's no preview to go to. */
export function saveDraft(draft: Draft): boolean {
  return save(DRAFT_KEY, draft);
}

/** The draft for this campaign, if any. Left in place, so a reload finds it again. */
export function readDraft(campaign: string): Draft | null {
  return read<Draft>(DRAFT_KEY, campaign);
}

/** Once it's sent: the draft goes, and the MP's name stays for the "sent" page. */
export function markSent(sent: Sent): void {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // The browser won't store anything, so there's no draft to remove.
  }
  save(SENT_KEY, sent);
}

/** The letter just sent for this campaign, if any. */
export function readSent(campaign: string): Sent | null {
  return read<Sent>(SENT_KEY, campaign);
}

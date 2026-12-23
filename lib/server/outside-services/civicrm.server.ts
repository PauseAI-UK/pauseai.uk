import "server-only";
import { z } from "zod";
import { config } from "@/lib/server/config.server";
import { parseJsonIfAny } from "@/lib/server/json.server";
import { kindOfStatus, OutsideFailure, retryAfterOf, type Shape } from "./outside-failure.server";
import { civicrmFake } from "@/lib/server/fixtures/fakes/civicrm";
import { OutsideBinding, REDIRECTS, type Repeat } from "./outside-binding.server";

// The only file that talks to Global's CRM, CiviCRM, through its chapter
// contacts API, with our UK chapter's key, CIVICRM_CHAPTER_KEY, and our
// Cloudflare Access service token, which gets each call past the Cloudflare
// Access in front of the CRM
// (https://github.com/PauseAI/pauseai-civicrm/blob/main/docs/api-access-tokens.md).
// Its spec is
// https://github.com/PauseAI/pauseai-civicrm/blob/main/docs/chapter-contacts-api.md.
// Both are in a private repo. Three actions: `get`,
// every UK chapter contact a page at a time, or those with some addresses;
// `checkSuppression`, whether PauseAI may email each of some addresses at
// all, or call or text each of some numbers; and `updateSubscriptions`, our opt-outs, and lifts of "No bulk
// emails", sent back.

const API = "https://crm.pauseai.info/civicrm/ajax/api4/PauseaiChapterContact";

/** How many contacts a page of the pull holds; a shorter page is the last. */
export const PAGE_SIZE = 500;

/** A contact's place on one of the UK lists: on it, off it by their choice, never opted in, or not someone it's for. */
export const LIST_STATUSES = ["subscribed", "unsubscribed", "not_opted_in", "not_on_list"] as const;
export type ListStatus = (typeof LIST_STATUSES)[number];

/** What a contact said on a join form they wanted to do, the last one recorded; `none` when they picked nothing, or weren't asked. */
export const INTENTS = ["act_now", "volunteer", "lead", "none", "keep_informed"] as const;
export type Intent = (typeof INTENTS)[number];

/** A UK chapter contact, as `get` gives it, its address trimmed and lowercased; each member detail null when CiviCRM has none. */
export type CivicrmContact = {
  contactId: number;
  /** Their Airtable Members record, which is a member's ID, or null. */
  airtableId: string | null;
  email: string;
  firstName: string | null;
  lastName: string | null;
  city: string | null;
  postalCode: string | null;
  /** The day they joined, YYYY-MM-DD. */
  joinedDate: string | null;
  intent: Intent | null;
  /** Their primary number. */
  phone: string | null;
  onHold: boolean;
  noBulkEmail: boolean;
  doNotEmail: boolean;
  doNotPhone: boolean;
  doNotSms: boolean;
  newsletter: ListStatus;
  volunteerUpdates: ListStatus;
};

/** CiviCRM failing: refusing a request, or answering with something that isn't what it's asked for. */
class CivicrmRequestError extends OutsideFailure {
  constructor(message: string, status = 0, retryAfter?: number) {
    super("civicrm", status ? kindOfStatus(status) : "unreadable", { status, message, retryAfter });
  }
}

class Civicrm extends OutsideBinding {
  readonly service = "civicrm";
  readonly hosts = ["crm.pauseai.info"];
  readonly fake = civicrmFake;
  readonly keyFrom = { setting: "CIVICRM_CHAPTER_KEY", read: () => config.civicrmChapterKey };

  /** CiviCRM refusing `url`'s action, with what it said. */
  override async refusal(res: Response): Promise<CivicrmRequestError> {
    return new CivicrmRequestError(
      `CiviCRM request failed with status ${res.status}: ${said(await res.text())}`,
      res.status,
      retryAfterOf(res),
    );
  }

  override notSet(): OutsideFailure {
    return new OutsideFailure("civicrm", "unauthorised", {
      message: "CIVICRM_CHAPTER_KEY isn't set, so nothing can be read from CiviCRM",
    });
  }
}

const civicrm = new Civicrm();

/** CIVICRM_CHAPTER_KEY, or throws: without it, nothing can be read from CiviCRM. */
export function civicrmKey(): Promise<string> {
  return civicrm.key();
}

/**
 * The Cloudflare Access service token's headers, or throws: Access refuses a
 * call without them, and they're sent to API's host alone, never logged.
 */
function accessHeaders(): Record<string, string> {
  const id = config.civicrmAccessClientId;
  const secret = config.civicrmAccessClientSecret;
  if (!id || !secret) {
    throw new OutsideFailure("civicrm", "unauthorised", {
      message: "CIVICRM_ACCESS_CLIENT_ID or CIVICRM_ACCESS_CLIENT_SECRET isn't set, so CiviCRM can't be called",
    });
  }
  return { "CF-Access-Client-Id": id, "CF-Access-Client-Secret": secret };
}

/** What CiviCRM says of a call it refuses. */
const REFUSAL = z.object({ error_message: z.string() });

/** The reason in CiviCRM's answer to a call it refused, or the whole answer if it isn't CiviCRM's JSON. */
function said(answer: string): string {
  return REFUSAL.safeParse(parseJsonIfAny(answer)).data?.error_message ?? answer;
}

/** Text, trimmed, or null, which blank text is too, and which CiviCRM may leave out. */
const DETAIL = z
  .string()
  .nullish()
  .transform((text) => text?.trim() || null);

/** An address, trimmed, which has to have something in it. */
const EMAIL = z.string().trim().min(1);

/** A contact, as `get` gives one: a field that isn't as described fails the page, rather than store a guess. */
const CONTACT = z
  .object({
    contact_id: z.int().positive(),
    airtable_id: z.string().nullable(),
    email: EMAIL,
    first_name: DETAIL,
    last_name: DETAIL,
    city: DETAIL,
    postal_code: DETAIL,
    joined_date: DETAIL.pipe(z.iso.date().nullable()),
    intent: DETAIL.pipe(z.enum(INTENTS).nullable()),
    phone: DETAIL,
    on_hold: z.boolean(),
    no_bulk_email: z.boolean(),
    do_not_email: z.boolean(),
    do_not_phone: z.boolean(),
    do_not_sms: z.boolean(),
    lists: z.object({ newsletter: z.enum(LIST_STATUSES), volunteer_updates: z.enum(LIST_STATUSES) }),
  })
  .transform((row): CivicrmContact => ({
    contactId: row.contact_id,
    airtableId: row.airtable_id || null,
    email: row.email.toLowerCase(),
    firstName: row.first_name,
    lastName: row.last_name,
    city: row.city,
    postalCode: row.postal_code,
    joinedDate: row.joined_date,
    intent: row.intent,
    phone: row.phone,
    onHold: row.on_hold,
    noBulkEmail: row.no_bulk_email,
    doNotEmail: row.do_not_email,
    doNotPhone: row.do_not_phone,
    doNotSms: row.do_not_sms,
    newsletter: row.lists.newsletter,
    volunteerUpdates: row.lists.volunteer_updates,
  }));

/**
 * Calls `action` with `params`, by GET in the URL, or by POST in the body,
 * which keeps addresses out of URL logs, and gives its rows, each of the
 * shape `row`. A redirect
 * isn't followed, as it would take the key and the token with it to wherever
 * it leads: it fails the call, as Access answers a call it doesn't let
 * through with one to its login page.
 */
async function call<T>(
  key: string,
  action: string,
  row: Shape<T>,
  params: object,
  how: { method: "GET" } | { method: "POST"; repeat: Repeat },
): Promise<T[]> {
  const { method } = how;
  const encoded = new URLSearchParams({ params: JSON.stringify(params) });
  const res = await civicrm.ask(method === "GET" ? `${API}/${action}?${encoded}` : `${API}/${action}`, {
    ...how,
    headers: {
      ...accessHeaders(),
      "X-Civi-Auth": `Bearer ${key}`,
      "X-Requested-With": "XMLHttpRequest",
      ...(method === "POST" && { "Content-Type": "application/x-www-form-urlencoded" }),
    },
    ...(method === "POST" && { body: encoded.toString() }),
    cache: "no-store",
    redirect: "manual",
    answers: REDIRECTS,
  });
  if (REDIRECTS.includes(res.status)) {
    throw new CivicrmRequestError(`CiviCRM's ${action} answered with a redirect, status ${res.status}`, res.status);
  }
  return (await civicrm.json(res, z.object({ values: z.array(row) }), action)).values;
}

/** A page of the UK chapter's contacts: up to PAGE_SIZE, in order of contact ID, after `after`. */
export async function fetchContactsPage(key: string, after: number): Promise<CivicrmContact[]> {
  return call(key, "get", CONTACT, { limit: PAGE_SIZE, after_contact_id: after }, { method: "GET" });
}

/** The most addresses `checkSuppression` takes a call, and events `updateSubscriptions` does. */
export const SUPPRESSION_BATCH = 500;
export const UPDATE_BATCH = 100;

/**
 * Whether PauseAI may email an address: `all` stops every email, `bulk` bulk
 * email, `none` neither. `unchecked` is CiviCRM not having looked: until
 * Global lets the check answer for everyone, it does for an address that
 * isn't a UK contact's, which then follows our own records, as the spec has
 * it.
 */
export const BLOCKS = ["none", "bulk", "all", "unchecked"] as const;
export type Block = (typeof BLOCKS)[number];

/** Whether PauseAI may call or text a number: "Do not phone" stops calls, "Do not SMS" texts, WhatsApp too. */
export type NumberBlock = { doNotPhone: boolean; doNotSms: boolean };

/** What `checkSuppression` says of each address and number it was asked about. */
export type Suppressions = { emails: Map<string, Block>; phones: Map<string, NumberBlock> };

/** What CiviCRM says of an address or a number it was asked about. */
const SUPPRESSION = z.union([
  // A flag is null for a number CiviCRM doesn't answer for.
  z.object({ phone: z.string(), do_not_phone: z.boolean().nullable(), do_not_sms: z.boolean().nullable() }),
  z.object({ email: EMAIL, block: z.enum(BLOCKS) }),
]);

/**
 * Whether PauseAI anywhere blocks email to each of `emails`, by "Do not
 * email" (`all`) or "No bulk emails" (`bulk`), across every contact with the
 * address, in any chapter or none; and calls or texts to each of `phones`,
 * in international format, by "Do not phone" or "Do not SMS": up to
 * SUPPRESSION_BATCH of both a call. Each address and number as it was
 * asked: CiviCRM echoes each as sent, and an address is matched to its echo
 * whatever its case or the space round it, so neither can lose one its
 * answer. A flag CiviCRM leaves null, for a number it doesn't answer for,
 * blocks nothing, as the spec has it follow our own records. Throws if any
 * sent is missing, which the spec says never happens, or an address's block
 * isn't one we know.
 */
export async function checkSuppression(key: string, emails: string[], phones: string[] = []): Promise<Suppressions> {
  const rows = await call(
    key,
    "checkSuppression",
    SUPPRESSION,
    { email: emails, phone: phones },
    {
      method: "POST",
      // It only checks, though it's a POST, which keeps the addresses out of the URL.
      repeat: "reads",
    },
  );
  const found: Suppressions = { emails: new Map(), phones: new Map() };
  const answered = new Map<string, Block>();
  for (const row of rows) {
    if ("phone" in row) {
      found.phones.set(row.phone, { doNotPhone: row.do_not_phone === true, doNotSms: row.do_not_sms === true });
    } else {
      answered.set(row.email.toLowerCase(), row.block);
    }
  }
  for (const email of emails) {
    const block = answered.get(email.trim().toLowerCase());
    if (block) found.emails.set(email, block);
  }
  const missing = emails.filter((email) => !found.emails.has(email)).length;
  if (missing) throw new CivicrmRequestError(`CiviCRM didn't say whether ${missing} addresses are blocked`);
  const missingPhones = phones.filter((phone) => !found.phones.has(phone)).length;
  if (missingPhones) throw new CivicrmRequestError(`CiviCRM didn't say whether ${missingPhones} numbers are blocked`);
  return found;
}

/**
 * A change to an address's UK list or flag, as `updateSubscriptions` takes it.
 * `civicrm_updates` can also hold a number's "Do not SMS" or "Do not phone",
 * which are never sent (lib/supporters/civicrm-updates.server.ts).
 */
export type SubscriptionEvent = {
  /** Ours, unique: sending it again changes nothing there. */
  eventId: string;
  email: string;
  change: "unsubscribe" | "resubscribe" | "no_bulk_email" | "allow_bulk_email" | "do_not_sms" | "do_not_phone";
  list?: "newsletter" | "volunteer_updates";
  /** From the last pull, for an opt-out. */
  contactId?: number;
  occurredAt: Date;
  /** Where the person did it. */
  source: string;
  /** For a lift: the words beside what they chose. */
  wording?: string;
};

/** What CiviCRM did with an event: applied it (or it was already so), refused an opt-in and why, or found it wrong. */
export type SubscriptionResult =
  { status: "accepted"; reason?: undefined } | { status: "refused" | "invalid"; reason: string };

/** What CiviCRM did with one event. */
const UPDATED = z.object({
  event_id: z.string(),
  status: z.enum(["accepted", "refused", "invalid"]),
  // Why an event wasn't accepted, in whichever of the two CiviCRM puts it.
  reason: z.string().nullish(),
  error: z.string().nullish(),
});

/**
 * Sends up to UPDATE_BATCH events, applied in order, and gives CiviCRM's
 * result for each by its ID. Throws if CiviCRM fails, so none has a result.
 */
export async function updateSubscriptions(
  key: string,
  events: SubscriptionEvent[],
): Promise<Map<string, SubscriptionResult>> {
  const rows = await call(
    key,
    "updateSubscriptions",
    UPDATED,
    {
      events: events.map((event) => ({
        event_id: event.eventId,
        email: event.email,
        change: event.change,
        ...(event.list && { list: event.list }),
        ...(event.contactId && { contact_id: event.contactId }),
        occurred_at: event.occurredAt.toISOString(),
        source: event.source,
        ...(event.wording && { wording: event.wording }),
      })),
    },
    // Sent twice, a change of subscription might be recorded twice.
    { method: "POST", repeat: "once" },
  );
  const results = new Map<string, SubscriptionResult>();
  for (const row of rows) {
    results.set(
      row.event_id,
      row.status === "accepted"
        ? { status: row.status }
        : { status: row.status, reason: row.reason ?? row.error ?? "" },
    );
  }
  return results;
}

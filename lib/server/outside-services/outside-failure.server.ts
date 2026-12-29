import "server-only";
import type { z } from "zod";

// One error for every outside service (docs/code-rules.md, "Errors"):
// whatever a binding in this folder throws is an OutsideFailure, or its own
// subclass of it, with the same fields whichever service it was. So a caller
// asks what kind of failure it was (`error.kind === "rate-limited"`), the
// same way for each, and never reads an error's words to find out. Each
// binding works out the kind, in one place, from the status and the
// service's own code.

/** The outside services, each with its name as an error's words say it. */
export const OUTSIDE_SERVICES = {
  anthropic: "Anthropic",
  blobs: "Netlify Blobs",
  civicrm: "CiviCRM",
  controlai: "ControlAI",
  geonames: "GeoNames",
  gmail: "Gmail",
  "google-maps": "Google Maps",
  "google-news": "Google News",
  "link-page": "A linked page",
  luma: "Luma",
  "map-tiles": "OpenStreetMap's map",
  "news-page": "A news page",
  netlify: "Netlify",
  "ni-assembly": "The Northern Ireland Assembly",
  parliament: "Parliament",
  photon: "Photon",
  postcodes: "postcodes.io",
  postmark: "Postmark",
  "scottish-parliament": "The Scottish Parliament",
  senedd: "The Senedd",
  stripe: "Stripe",
  turnstile: "Turnstile",
  whatsapp: "WhatsApp",
  wikidata: "Wikidata",
} as const;

export type OutsideService = keyof typeof OUTSIDE_SERVICES;

/**
 * Each kind of failure, and whether it passes by itself, so that asking
 * again, a little later, may well work. One that doesn't needs someone to
 * do something first, so asking again only asks for the same answer.
 */
export const FAILURE_KINDS = {
  /** No answer, as the connection failed. */
  unreachable: { passes: true },
  /** No answer in the time it was given. */
  timeout: { passes: true },
  /** Asked too much: after `retryAfter`, where the service says. */
  "rate-limited": { passes: true },
  /** The service's own error (500 and up): it failed, not what we asked. */
  "server-error": { passes: true },
  /** Our key or token is missing, wrong or no longer accepted. */
  unauthorised: { passes: false },
  /** What was asked for isn't there. */
  "not-found": { passes: false },
  /** The service said no to what was asked, as a 400 does. */
  refused: { passes: false },
  /** An answer the site can't read: not JSON where it should be, or without a field it reads. Our code needs to change. */
  unreadable: { passes: false },
} as const satisfies Record<string, { passes: boolean }>;

export type FailureKind = keyof typeof FAILURE_KINDS;

/** Whether a failure of `kind` passes by itself (FAILURE_KINDS). */
export function passes(kind: FailureKind): boolean {
  return FAILURE_KINDS[kind].passes;
}

/**
 * Whose fault a failure to send a message is, as the binding that sends it
 * says of its own (GmailError, PostmarkError), from the service's statuses
 * and codes:
 *
 * - `fix`: the account's, till someone fixes it, as when its credentials are refused;
 * - `later`: the account's or the service's for now, as a limit or an outage is, which passes by itself;
 * - `message`: the message's own, which no other message shares.
 *
 * Nothing went in any of them: the service answered, or was never asked.
 */
export type SendFault = "fix" | "later" | "message";

/** How much of a service's own message is kept. */
const SAID_KEPT = 500;

export type FailureDetails = {
  /** The HTTP status, or 0 if there was no answer. */
  status?: number;
  /** The service's own error code, where it has one. */
  serviceCode?: string | number;
  /** The service's own message. */
  said?: string;
  /** What was asked for, a path or a URL, for the error's words. */
  asked?: string;
  /** How many seconds to wait before trying again, where the service says. */
  retryAfter?: number;
  /** The error's words, in place of those written from the rest. */
  message?: string;
  cause?: unknown;
};

/** The kind of failure a status says, by itself: a binding that knows more from the service's own code says so. */
export function kindOfStatus(status: number): FailureKind {
  if (status === 429) return "rate-limited";
  if (status === 401 || status === 403) return "unauthorised";
  if (status === 404) return "not-found";
  if (status >= 500) return "server-error";
  return "refused";
}

/** The seconds a response's Retry-After header says to wait, if it says. */
export function retryAfterOf(res: Response): number | undefined {
  const header = res.headers.get("retry-after");
  const seconds = Number(header);
  return header !== null && header !== "" && Number.isFinite(seconds) ? seconds : undefined;
}

/** A failure's words, from its parts. */
function words(service: OutsideService, kind: FailureKind, { status, said, asked }: FailureDetails): string {
  const name = OUTSIDE_SERVICES[service];
  const detail = `${asked ? ` for ${asked}` : ""}${said ? `: ${said.slice(0, SAID_KEPT)}` : ""}`;
  if (kind === "unreachable") return `${name} couldn't be reached${detail}`;
  if (kind === "timeout") return `${name} didn't answer in time${detail}`;
  if (kind === "unreadable") return `${name} gave an answer that can't be read${detail}`;
  return status ? `${name} answered ${status}${detail}` : `${name} refused${detail}`;
}

/** An outside service failing, in a way that's the same for each. */
export class OutsideFailure extends Error {
  readonly service: OutsideService;
  readonly kind: FailureKind;
  /** The HTTP status, or 0 if there was no answer. */
  readonly status: number;
  /** The service's own error code, where it has one: Postmark's ErrorCode, WhatsApp's code. */
  readonly serviceCode?: string | number;
  /** The service's own message, cut short. */
  readonly said?: string;
  /** How many seconds to wait before trying again, where the service says. */
  readonly retryAfter?: number;

  constructor(service: OutsideService, kind: FailureKind, details: FailureDetails = {}) {
    super(details.message ?? words(service, kind, details), { cause: details.cause });
    this.name = new.target.name;
    this.service = service;
    this.kind = kind;
    this.status = details.status ?? 0;
    this.serviceCode = details.serviceCode;
    this.said = details.said?.slice(0, SAID_KEPT) || undefined;
    this.retryAfter = details.retryAfter;
  }
}

/**
 * The failure for an answer that isn't ok: its kind from its status, with
 * the wait its Retry-After says, and `details` for what the binding read
 * from its body.
 */
export function refusal(service: OutsideService, res: Response, details: FailureDetails = {}): OutsideFailure {
  return new OutsideFailure(service, kindOfStatus(res.status), {
    status: res.status,
    retryAfter: retryAfterOf(res),
    ...details,
  });
}

/** The failure for a key or token of ours that isn't set, named by its setting: nothing was asked. */
export function notSet(service: OutsideService, setting: string): OutsideFailure {
  return new OutsideFailure(service, "unauthorised", { message: `${setting} is not set` });
}

/** What an outside service's JSON has to look like, as zod describes it: the fields the site reads, each with what it can be. */
export type Shape<T> = z.ZodType<T>;

/** How many of an answer's faults its failure names: a list whose every row lacks a field has as many as it has rows. */
const FAULTS_NAMED = 5;

/**
 * Each fault zod found, and where. For a union, whose own fault says only
 * that no shape in it matched, those of the shape that came closest.
 */
function faultsIn(issues: readonly z.core.$ZodIssue[]): { path: PropertyKey[]; message: string }[] {
  return issues.flatMap(({ path, message, ...issue }) => {
    const closest =
      issue.code === "invalid_union" ? issue.errors.toSorted((one, other) => one.length - other.length)[0] : undefined;
    return closest
      ? faultsIn(closest).map((fault) => ({ ...fault, path: [...path, ...fault.path] }))
      : [{ path, message }];
  });
}

/**
 * `body`, once it matches `shape`, with the fields the shape names alone;
 * or the failure naming each field that doesn't, as when a service has
 * renamed one. It says where each is and what was expected, never the value
 * that was there, which can be someone's.
 */
export function readShape<T>(
  service: OutsideService,
  shape: Shape<T>,
  body: unknown,
  { status, asked }: Pick<FailureDetails, "status" | "asked"> = {},
): { data: T } | { failure: OutsideFailure } {
  const read = shape.safeParse(body);
  if (read.success) return { data: read.data };
  const found = faultsIn(read.error.issues);
  const faults = found
    .slice(0, FAULTS_NAMED)
    .map(({ path, message }) => `${path.join(".") || "the whole"}: ${message}`);
  const more = found.length > FAULTS_NAMED ? `; and ${found.length - FAULTS_NAMED} more` : "";
  const message = `${OUTSIDE_SERVICES[service]}'s JSON${asked ? ` for ${asked}` : ""} isn't the shape we read: ${faults.join("; ")}${more}`;
  return { failure: new OutsideFailure(service, "unreadable", { status, message }) };
}

/** `body` of `shape`, as readShape gives it, or throws its failure. */
export function shaped<T>(
  service: OutsideService,
  shape: Shape<T>,
  body: unknown,
  details: Pick<FailureDetails, "status" | "asked"> = {},
): T {
  const read = readShape(service, shape, body, details);
  if ("failure" in read) throw read.failure;
  return read.data;
}

/**
 * `text` as JSON of `shape`, or an OutsideFailure for text that isn't JSON,
 * or is JSON of another shape: a service answering with a page of HTML
 * where its JSON should be, or without a field the site reads, has failed,
 * as surely as one that answers 500.
 */
export function outsideJson<T>(
  service: OutsideService,
  shape: Shape<T>,
  text: string,
  { status, asked }: Pick<FailureDetails, "status" | "asked"> = {},
): T {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch (error) {
    throw new OutsideFailure(service, "unreadable", {
      status,
      message: `${OUTSIDE_SERVICES[service]} answered ${status ?? "us"} with a body that isn't JSON`,
      cause: error,
    });
  }
  return shaped(service, shape, body, { status, asked });
}

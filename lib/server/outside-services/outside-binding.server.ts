import "server-only";
import type { KeyService } from "@/lib/keys/keys";
import type { Organisation } from "@/lib/organisations";
import type { Fake } from "@/lib/server/fixtures/fake";
import { config } from "@/lib/server/config.server";
import {
  notSet,
  OUTSIDE_SERVICES,
  OutsideFailure,
  outsideJson,
  type OutsideService,
  passes,
  refusal,
  type Shape,
} from "./outside-failure.server";
import { OUTSIDE_TIMEOUT_MS, outsideFetch, type OutsideInit } from "./outside-fetch.server";
import { deadline } from "./time-left.server";

// What every binding in this folder is: an OutsideBinding, one for each
// service, which holds what the service is (its name, the hosts it asks, the
// fake that answers in its place in a fixture build, and where its key is)
// and asks it the one way. Its ask() asks again, a little later, after a
// failure that passes by itself, where that's safe and there's time; and
// throws for an answer that isn't ok, unless the caller names the statuses
// it takes as answers, so no binding takes a refusal for an empty answer;
// and its json() fails as the service's for a body that isn't JSON, or isn't
// the shape its caller describes. tests/checks/outside-bindings.test.ts checks
// the bindings against OUTSIDE_SERVICES, the fakes and Oxlint's SERVICES.

/**
 * Where a binding's key is:
 *
 * - `organisation`: the organisation's own, pasted into its Keys page, or the
 *   environment's for an organisation that reads its keys from there
 *   (lib/server/organisation-keys.server.ts);
 * - `setting`: the site's, in the environment, by the setting's name, as
 *   config reads it;
 * - `handedIn`: the caller's to hand in with each call, for the reason given;
 * - null: the service takes none.
 */
export type KeyFrom =
  { organisation: KeyService } | { setting: string; read: () => string | undefined } | { handedIn: string } | null;

/**
 * What happens if a request that sends something reaches the service twice,
 * which asking again after no answer can do, as the first may have arrived:
 *
 * - `reads`: nothing, as it only reads, though it isn't a GET, such as a
 *   Wikidata query or a lookup of many postcodes;
 * - `same-result`: it's done once however often it's sent, such as adding a
 *   label to an email, or a guest Luma already has;
 * - `once`: it's done twice, such as an email sent. It's asked again only
 *   after "too many requests", when the service did nothing.
 */
export type Repeat = "reads" | "same-result" | "once";

/** The methods of a request that sends something, which has to say what happens if it's sent twice. */
type Sending = "POST" | "PUT" | "PATCH" | "DELETE";

/** A request's method, and, for one that sends, its Repeat, which it has to give. */
export type Sent = { method?: "GET" | "HEAD"; repeat?: undefined } | { method: Sending; repeat: Repeat };

/** How a binding asks: as outsideFetch does, with what the answer may be, and, for a request that sends, its Repeat. */
export type Ask = Omit<OutsideInit, "method"> & {
  /** The statuses that aren't ok which the caller takes as answers, as a 404 for something that isn't there. */
  answers?: readonly number[];
  /** What was asked for, a path or a URL, for a failure's words: never anything that names a person. */
  asked?: string;
  /** When an answer is needed by, as a time in milliseconds, where it's sooner than the work's deadline(). */
  until?: number;
} & Sent;

/** The method and Repeat of a request a client library makes, whose method is any string: `repeat` for one that sends. */
export function methodOf(method: string | undefined, repeat: Repeat): Sent {
  const upper = (method ?? "GET").toUpperCase();
  return upper === "GET" || upper === "HEAD" ? { method: upper } : { method: upper as Sending, repeat };
}

/** The waits before each time a request is asked again, in seconds. */
export const WAITS = [1, 2, 4, 8];

/** How far each wait may be from WAITS', either way, so requests that failed together aren't all asked again together. */
const SPREAD = 0.2;

/** The least time worth asking again with: less, and the answer can't come before the deadline. */
export const LEAST_TRY_MS = 3_000;

/**
 * The time an answer is needed by, when no deadline is set (deadline()), as
 * for a person waiting on a page: room for one quick try again.
 */
export const QUICK_MS = 5_000;

/**
 * How long to wait before asking again, in milliseconds, after `failure`
 * the `attempt`th time a request was asked (from 0), as `repeat` says, or
 * null where it isn't asked again: a failure that doesn't pass by itself, a
 * request that would be done twice (but after "too many requests"), the
 * waits used up, or no time to ask again before `until`, by the wait
 * before it's spread, so whether it's asked again doesn't depend on chance.
 * `random` is Math.random, or a test's.
 */
export function againAfter(
  failure: OutsideFailure,
  repeat: Repeat,
  attempt: number,
  now: number,
  until: number,
  random: () => number = Math.random,
): number | null {
  const worth = repeat === "once" ? failure.kind === "rate-limited" : passes(failure.kind);
  if (!worth || attempt >= WAITS.length) return null;
  if (failure.retryAfter !== undefined) {
    const told = failure.retryAfter * 1000;
    return now + told + LEAST_TRY_MS <= until ? told : null;
  }
  const ms = WAITS[attempt] * 1000;
  return now + ms + LEAST_TRY_MS <= until ? ms * (1 + SPREAD * (2 * random() - 1)) : null;
}

/** Waits `ms` milliseconds. */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** How ask() waits: sleep(), which a test watches, or skips (tests/vitest.setup.node.ts). */
export const waiting = { for: sleep };

/** The statuses of a redirect, which a caller that reads where it leads takes as answers. */
export const REDIRECTS: readonly number[] = [301, 302, 303, 307, 308];

/** Every binding made, which tests/checks/outside-bindings.test.ts compares with the lists of services. */
export const BINDINGS: OutsideBinding[] = [];

/** An outside service, as its binding asks it. */
export abstract class OutsideBinding {
  constructor() {
    BINDINGS.push(this);
  }

  /** Which service it is, as a failure names it. */
  abstract readonly service: OutsideService;
  /**
   * The hosts it asks, or null where they aren't its own to name: an
   * address someone linked, or one Netlify gives.
   */
  abstract readonly hosts: readonly string[] | null;
  /** What answers in its place in a fixture build (lib/server/fixtures/fakes/). */
  abstract readonly fake: Fake;
  abstract readonly keyFrom: KeyFrom;

  /**
   * Its key, or null where none is set, or where it takes none of its own.
   * A key that's set but can't be read, as when ORG_KEYS_KEY has changed, is
   * an OutsideFailure of kind `unauthorised`, as a key that's refused is.
   */
  async keyIfAny(): Promise<string | null> {
    const from = this.keyFrom;
    if (from === null || "handedIn" in from) return null;
    if ("setting" in from) return from.read() || null;
    // Loaded when it's first asked: the public pages' events import the bindings, and the gallery's browser
    // tests bundle them, where there's no database to load.
    const { organisationKey } = await import("@/lib/server/organisation-keys.server");
    try {
      return (await organisationKey(from.organisation)) || null;
    } catch (cause) {
      throw new OutsideFailure(this.service, "unauthorised", {
        message: `${OUTSIDE_SERVICES[this.service]}'s key couldn't be read`,
        cause,
      });
    }
  }

  /** Its key, or the failure for one that isn't set (notSet()). */
  async key(): Promise<string> {
    const key = await this.keyIfAny();
    if (!key) throw this.notSet();
    return key;
  }

  /** The failure for a key that isn't set, named by its setting. A binding with a failure of its own overrides it. */
  notSet(): OutsideFailure {
    const from = this.keyFrom;
    return notSet(this.service, from && "setting" in from ? from.setting : `${OUTSIDE_SERVICES[this.service]}'s key`);
  }

  /**
   * The failure for an answer that isn't ok, to what `ask` asked of `url`. A
   * binding that knows more from the service's own code or words overrides
   * it, as Postmark's does.
   */
  refusal(res: Response, _url: string, { asked }: Ask): OutsideFailure | Promise<OutsideFailure> {
    return refusal(this.service, res, asked ? { asked } : {});
  }

  /**
   * The service's answer to `url`, asked as `ask` says, through outsideFetch.
   * After a failure, asked again as againAfter() says, before the sooner of
   * `ask.until` and the work's deadline(), or QUICK_MS from now where
   * neither is set; each try is given the time left, up to
   * OUTSIDE_TIMEOUT_MS. A fixture build asks again without waiting, as its
   * fakes answer at once. Throws the last failure: the binding's refusal()
   * for an answer that isn't ok, but for a status the caller names in
   * `answers`, or no answer.
   */
  async ask(url: string, ask: Ask = {}): Promise<Response> {
    const { answers = [], asked: _asked, until: by, repeat = "reads", ...init } = ask;
    const set = [by, deadline()].filter((time) => time !== undefined);
    const until = set.length > 0 ? Math.min(...set) : Date.now() + QUICK_MS;
    for (let attempt = 0; ; attempt++) {
      let failure: OutsideFailure;
      try {
        const res = await outsideFetch(this, url, {
          ...init,
          signal: init.signal ?? this.timeLeft(until, set.length > 0),
        });
        if (res.ok || answers.includes(res.status)) return res;
        failure = await this.refusal(res, url, ask);
      } catch (error) {
        if (!(error instanceof OutsideFailure)) throw error;
        failure = error;
      }
      const wait = init.signal?.aborted ? null : againAfter(failure, repeat, attempt, Date.now(), until);
      if (wait === null) throw failure;
      if (!config.fixtures) await waiting.for(wait);
    }
  }

  /** The signal that ends a try at OUTSIDE_TIMEOUT_MS, or at `until`, where it was `set` and is sooner, but never in less than LEAST_TRY_MS. */
  private timeLeft(until: number, set: boolean): AbortSignal {
    const left = set ? Math.max(until - Date.now(), LEAST_TRY_MS) : OUTSIDE_TIMEOUT_MS;
    return AbortSignal.timeout(Math.min(left, OUTSIDE_TIMEOUT_MS));
  }

  /**
   * Where an answer to what `ask` asked of `url` redirects, or null for one
   * that isn't a redirect. A redirect with nowhere to go is a refusal.
   */
  async redirect(res: Response, url: string, ask: Ask): Promise<URL | null> {
    if (!REDIRECTS.includes(res.status)) return null;
    const location = res.headers.get("location");
    if (!location) throw await this.refusal(res, url, ask);
    return new URL(location, url);
  }

  /**
   * An answer's body as JSON of `shape`, past any byte-order mark, or an
   * OutsideFailure for one that isn't JSON or isn't that shape. It's the only
   * way a binding reads JSON, so no answer's fields are taken on trust
   * (ANSWER_RULES in oxlint.config.mts). `asked` is what was asked for, for
   * the failure's words: never anything that names a person.
   */
  async json<T>(res: Response, shape: Shape<T>, asked?: string): Promise<T> {
    const text = (await res.text()).replace(/^\uFEFF/, "");
    return outsideJson(this.service, shape, text, { status: res.status, asked });
  }

  /**
   * Who we are, to a service that asks every client to say, as Wikidata's
   * and OpenStreetMap's policies do: the organisation in hand, by its name
   * and its address.
   */
  async introduction(): Promise<string> {
    const { name, origin } = await ourOrganisation();
    return `${name} (${origin})`;
  }
}

/** The organisation in hand, whose work a binding asks for. */
export async function ourOrganisation(): Promise<Organisation> {
  // Loaded when it's first asked, as the key store is (keyIfAny()).
  const { currentOrganisation } = await import("@/lib/server/organisation.server");
  return currentOrganisation();
}

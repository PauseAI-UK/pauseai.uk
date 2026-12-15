import "server-only";
import type { KeyService } from "@/lib/keys/keys";
import type { Organisation } from "@/lib/organisations";
import type { Fake } from "@/lib/server/fixtures/fake";
import {
  notSet,
  OUTSIDE_SERVICES,
  OutsideFailure,
  outsideJson,
  type OutsideService,
  refusal,
} from "./outside-failure.server";
import { outsideFetch, type OutsideInit } from "./outside-fetch.server";

// What every binding in this folder is: an OutsideBinding, one for each
// service, which holds what the service is (its name, the hosts it asks, the
// fake that answers in its place in a fixture build, and where its key is)
// and asks it the one way. Its ask() throws for an answer that isn't ok,
// unless the caller names the statuses it takes as answers, so no binding
// takes a refusal for an empty answer; and its json() fails as the service's
// for a body that isn't JSON. tests/checks/outside-bindings.test.ts checks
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

/** How a binding asks: as outsideFetch does, with what the answer may be. */
export type Ask = OutsideInit & {
  /** The statuses that aren't ok which the caller takes as answers, as a 404 for something that isn't there. */
  answers?: readonly number[];
  /** What was asked for, a path or a URL, for a failure's words: never anything that names a person. */
  asked?: string;
};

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
   * Throws the binding's refusal() for an answer that isn't ok, but for a
   * status the caller names in `answers`.
   */
  async ask(url: string, ask: Ask = {}): Promise<Response> {
    const { answers = [], asked: _asked, ...init } = ask;
    const res = await outsideFetch(this, url, init);
    if (!res.ok && !answers.includes(res.status)) throw await this.refusal(res, url, ask);
    return res;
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

  /** An answer's body as JSON, past any byte-order mark, or an OutsideFailure for one that isn't JSON. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- as Response.json() gives it, for the binding to read.
  async json(res: Response): Promise<any> {
    const text = (await res.text()).replace(/^﻿/, "");
    return outsideJson(this.service, new Response(text, { status: res.status }));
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

import "server-only";
import { NextResponse } from "next/server";
import type { Organisation } from "@/lib/organisations";
import type { Reported } from "@/lib/problems";
import { currentOrganisation, inOrganisation } from "./organisation.server";
import { type OutsideService, type Shape, readShape } from "./outside-services/outside-failure.server";
import { note, problem } from "./problems.server";

// A webhook's route: an outside service calling the site to say what
// happened there. Each route under app/api/ gives webhookRoute() its spec,
// every part of it, and this module owns the order of the steps and what
// each failure answers, the same for every service:
//
// 1. A call that isn't the service's is answered 401.
// 2. One without the ID its service gives each call is answered 400.
// 3. The rest is done as the organisation the call is for (inOrganisation()).
// 4. A body that isn't JSON is reported as a problem and answered 200: it
//    would read no better sent again, and a service sends a call again
//    until it's answered 2xx.
// 5. Each event the body carries goes to the handler for its type. One of
//    a type the site handles none of is noted in the log, and passed over.
//    One that isn't the shape its type should be, as when the service has
//    renamed a field, is thrown once the rest are handled, so it isn't lost:
//    the service sends it again, by when the site may read it.
// 6. What a handler throws is thrown on. Next answers 500, so the service
//    sends the call again, and keeps the error under its own words
//    (lib/oversight/errors-seen.server.ts).
// 7. The call is answered 200 with what its handlers did, which the log
//    notes too.

/**
 * In place of an organisation in what a spec's `verify` answers: nothing in
 * the call says whose it is, so it's for the organisation whose address it
 * came to. Only a route says so, in its spec, and it's served only at the
 * addresses that serve the rest of the API (tests/checks/webhook-routes.test.ts).
 */
export const WHOSE_ADDRESS: unique symbol = Symbol("the organisation whose address the call came to");

/** Who sent a call, once verified: the organisation it's for, with anything else its signature says. */
export type WebhookSigner = { organisation: Organisation | typeof WHOSE_ADDRESS };

/** How a spec reads a call's ID from its request, or null for a service that gives none. */
type IdReader = ((request: Request) => string | null) | null;

/** How a body is read, by the name a spec gives it: each parses the raw body, and throws on one that isn't its kind. */
const BODIES = {
  json: (raw: string): object => {
    const body: unknown = JSON.parse(raw);
    if (typeof body !== "object" || body === null) throw new TypeError("Not a JSON object");
    return body;
  },
};

/** One thing a call's body says happened: its type, as the service names it, and the event as it came, not yet checked. */
export type WebhookEvent = { type: unknown; event: unknown };

/** The shape of each type of event a site's route handles, by the type. */
type Shapes = Record<string, Shape<unknown>>;

/** What handles each type of event `Each` describes: it's given the event once it's of its shape, and answers what it did. */
export type HandlersOf<Each extends Shapes, Did, Call = unknown> = {
  [Type in keyof Each]: (event: Each[Type]["_output"], call: Call) => Did | Promise<Did>;
};

/** The call a handler's event came in: its request, who sent it, and its ID where its service gives one. */
export type WebhookCall<By extends WebhookSigner, Id extends IdReader = IdReader> = {
  request: Request;
  by: By;
  id: Id extends null ? null : string;
};

/**
 * What a webhook's route says of its service. Every part is required: one
 * with nothing to say for a part says so, with `null` or a named choice.
 */
export type WebhookSpec<Each extends Shapes, By extends WebhookSigner, Id extends IdReader, Did> = {
  /** The service, as the log names it: "Luma". */
  from: string;
  /** The service, as an event of the wrong shape is reported. */
  service: OutsideService;
  /**
   * Who sent the call, from its request and its body as it came, or
   * nothing for a call that isn't the service's. It names the organisation
   * the call is for, or WHOSE_ADDRESS.
   */
  verify: (request: Request, rawBody: string) => By | undefined | Promise<By | undefined>;
  /**
   * The service's ID for the call, the same each time it sends it again,
   * which the handlers are given to do their work once. `null` for a
   * service that gives none, with a comment saying what a call sent again
   * then does.
   */
  id: Id;
  /** How the body is read. */
  body: keyof typeof BODIES;
  /** The events a body carries, each with its type (oneEvent(), for a body that is one). */
  events: (body: object) => WebhookEvent[];
  /** The types of event the site handles, each with the shape it has to be. */
  shapes: Each;
  /** What handles an event of each of `shapes`: it answers what it did. */
  handlers: HandlersOf<NoInfer<Each>, Did, WebhookCall<By, Id>>;
  /** The problems it reports, each one a feature declares: `unreadable`, a verified call whose body isn't JSON. */
  problems: { unreadable: Reported };
  /** What the call answers, from what each event's handler did, in the body's order: none for a body it couldn't read. */
  answer: (did: Did[]) => object | Promise<object>;
};

/** A spec's `events` for a service whose call carries one event, the body itself, whose type is its field `typeField`. */
export function oneEvent(typeField: string): (body: object) => WebhookEvent[] {
  return (body) => [{ type: new Map(Object.entries(body)).get(typeField), event: body }];
}

/** A call's body; undefined, having reported it with the reader's own error, if it isn't of its kind. */
function bodyOf(kind: keyof typeof BODIES, raw: string, unreadable: Reported): object | undefined {
  try {
    return BODIES[kind](raw);
  } catch (error) {
    problem(unreadable, error);
    return undefined;
  }
}

/** An event's type as the log writes it: its name, or whatever stands where a name should. */
function named(type: unknown): string {
  return typeof type === "string" ? type : `${JSON.stringify(type)}`;
}

/**
 * The POST handler of a webhook's route, from its spec: the steps at the
 * top of this module. A new service's webhook is a spec handed to this,
 * never a handler written out (tests/checks/webhook-routes.test.ts).
 */
export function webhookRoute<Each extends Shapes, By extends WebhookSigner, Id extends IdReader, Did>(
  spec: WebhookSpec<Each, By, Id, Did>,
): (request: Request) => Promise<Response> {
  const handled = (type: unknown): type is keyof Each & string =>
    typeof type === "string" && Object.hasOwn(spec.shapes, type);
  return async (request) => {
    const raw = await request.text();
    const by = await spec.verify(request, raw);
    if (!by) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
    const id = spec.id === null ? null : spec.id(request);
    if (spec.id !== null && !id) return NextResponse.json({ error: "No ID" }, { status: 400 });
    const organisation = by.organisation === WHOSE_ADDRESS ? await currentOrganisation() : by.organisation;
    return inOrganisation(organisation, async () => {
      const call = { request, by, id } as WebhookCall<By, Id>;
      const who = [`${spec.from} webhook`, ...(id ? [id] : [])].join(" ");
      const body = bodyOf(spec.body, raw, spec.problems.unreadable);
      const events = body ? spec.events(body) : [];
      const did: Did[] = [];
      const misshapen: Error[] = [];
      for (const { type, event } of events) {
        if (!handled(type)) {
          note(`${who}: no handler for ${named(type)}`);
          continue;
        }
        const read = readShape(spec.service, spec.shapes[type], event, { asked: `a ${type} webhook` });
        if ("failure" in read) misshapen.push(read.failure);
        else did.push(await spec.handlers[type](read.data, call));
      }
      if (misshapen.length > 0) throw misshapen[0];
      const answer = await spec.answer(did);
      note(`${[who, ...events.map(({ type }) => named(type))].join(", ")}: ${JSON.stringify(answer)}`);
      return NextResponse.json(answer);
    });
  };
}

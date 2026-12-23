import "server-only";
import type { Body } from "@/lib/politician-houses";
import type { BodyList } from "@/lib/politicians/body-definition";
import { devolvedBodiesFake } from "@/lib/server/fixtures/fakes/devolved-bodies";
import { OutsideBinding } from "./outside-binding.server";
import { shaped } from "./outside-failure.server";

// The Scottish Parliament's, the Senedd's and the Northern Ireland Assembly's
// open data, no key needed. lib/politicians/scottish-parliament.ts, lib/politicians/senedd.ts and
// lib/politicians/ni-assembly.ts know their paths and read their answers; this fetches
// them.

/** A body whose open data this asks: each but Parliament, which has a binding of its own (parliament.server.ts). */
export type DevolvedBody = Exclude<Body, "parliament">;

/** A body's open data, each its own service, as a failure names it. */
class DevolvedBodyData extends OutsideBinding {
  readonly fake = devolvedBodiesFake;
  readonly keyFrom = null;

  constructor(
    readonly service: DevolvedBody,
    readonly hosts: readonly string[],
  ) {
    super();
  }
}

/** Each body's open data. */
export const DEVOLVED_BODIES: { [B in DevolvedBody]: DevolvedBodyData } = {
  "scottish-parliament": new DevolvedBodyData("scottish-parliament", ["data.parliament.scot"]),
  senedd: new DevolvedBodyData("senedd", ["business.senedd.wales"]),
  "ni-assembly": new DevolvedBodyData("ni-assembly", ["data.niassembly.gov.uk"]),
};

/** How an answer is asked for, by what it's written in. */
const ACCEPT = { json: "application/json", xml: "text/xml" };

/**
 * What a body's open data answers to one of its lists, of the list's shape:
 * JSON as it parses, or XML as its text. Each asks with who we are, as the
 * Senedd refuses some clients' own User-Agents, curl's among them, with a 403.
 */
export async function devolvedBodyAnswer<Answer>(
  body: DevolvedBody,
  { url, as, shape }: BodyList<Answer>,
): Promise<Answer> {
  const data = DEVOLVED_BODIES[body];
  const res = await data.ask(url, {
    asked: url,
    headers: { Accept: ACCEPT[as], "User-Agent": await data.introduction() },
    cache: "no-store",
  });
  return as === "json" ? data.json(res, shape, url) : shaped(body, shape, await res.text(), { asked: url });
}

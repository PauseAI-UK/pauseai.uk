import "server-only";
import type { Body } from "@/lib/politician-houses";
import { devolvedBodiesFake } from "@/lib/server/fixtures/fakes/devolved-bodies";
import { OutsideBinding } from "./outside-binding.server";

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

/** How an answer is asked for and read, by what it's written in: JSON as it parses, XML as its text. */
const FORMATS = {
  json: { accept: "application/json", read: (data: DevolvedBodyData, res: Response) => data.json(res) },
  xml: { accept: "text/xml", read: (_data: DevolvedBodyData, res: Response) => res.text() },
};

/**
 * What a body's open data answers at `url`: JSON as it parses, or XML as its
 * text. Each asks with who we are, as the Senedd refuses some clients' own
 * User-Agents, curl's among them, with a 403.
 */
export async function devolvedBodyAnswer(body: DevolvedBody, url: string, as: keyof typeof FORMATS): Promise<unknown> {
  const { accept, read } = FORMATS[as];
  const data = DEVOLVED_BODIES[body];
  const res = await data.ask(url, {
    asked: url,
    headers: { Accept: accept, "User-Agent": await data.introduction() },
    cache: "no-store",
  });
  return read(data, res);
}

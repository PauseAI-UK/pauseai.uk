import "server-only";
import type { Body } from "@/lib/politician-houses";
import { refusal } from "./outside-failure.server";
import { devolvedBodiesFake } from "@/lib/server/fixtures/fakes/devolved-bodies";
import { outsideFetch } from "./outside-fetch.server";

// The Scottish Parliament's, the Senedd's and the Northern Ireland Assembly's
// open data, no key needed. lib/politicians/scottish-parliament.ts, lib/politicians/senedd.ts and
// lib/politicians/ni-assembly.ts know their paths and read their answers; this fetches
// them.

/**
 * Who we are, to the bodies' servers. The Senedd's refuses some clients'
 * own User-Agents, curl's among them, with a 403.
 */
const USER_AGENT = "PauseAI UK (https://pauseai.uk)";

/** A body whose open data this asks: each but Parliament, which has a binding of its own (parliament.server.ts). */
export type DevolvedBody = Exclude<Body, "parliament">;

/** How an answer is asked for and read, by what it's written in: JSON as it parses, XML as its text. */
const FORMATS = {
  json: { accept: "application/json", read: (res: Response): Promise<unknown> => res.json() },
  xml: { accept: "text/xml", read: (res: Response): Promise<unknown> => res.text() },
};

/** What a body's open data answers at `url`: JSON as it parses, or XML as its text. */
export async function devolvedBodyAnswer(body: DevolvedBody, url: string, as: keyof typeof FORMATS): Promise<unknown> {
  const { accept, read } = FORMATS[as];
  const res = await outsideFetch({ service: body, fake: devolvedBodiesFake }, url, {
    headers: { Accept: accept, "User-Agent": USER_AGENT },
    cache: "no-store",
  });
  if (!res.ok) throw refusal(body, res, { asked: url });
  return read(res);
}

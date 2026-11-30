import "server-only";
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

export type DevolvedBody = "scottish-parliament" | "senedd" | "ni-assembly";

async function fetchOk(body: DevolvedBody, url: string, accept: string): Promise<Response> {
  const res = await outsideFetch({ service: body, fake: devolvedBodiesFake }, url, {
    headers: { Accept: accept, "User-Agent": USER_AGENT },
    cache: "no-store",
  });
  if (!res.ok) throw refusal(body, res, { asked: url });
  return res;
}

/** What a body's open data answers at `url`, as JSON. */
export async function devolvedBodyJson(body: DevolvedBody, url: string): Promise<unknown> {
  return (await fetchOk(body, url, "application/json")).json();
}

/** What a body's open data answers at `url`, as XML's text. */
export async function devolvedBodyXml(body: DevolvedBody, url: string): Promise<string> {
  return (await fetchOk(body, url, "text/xml")).text();
}

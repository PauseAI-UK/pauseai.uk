import "server-only";
import { outsideJson, refusal } from "./outside-failure.server";
import { wikidataFake } from "@/lib/server/fixtures/fakes/wikidata";
import { outsideFetch, type Outside } from "./outside-fetch.server";

const WIKIDATA: Outside = { service: "wikidata", fake: wikidataFake };

// Wikidata's query service, and TheyWorkForYou's people data on GitHub, no
// key needed. lib/politicians/wikidata.ts knows their addresses, writes the
// queries and reads the answers; this fetches them.

/** Who we are, as Wikidata asks of every client (https://meta.wikimedia.org/wiki/User-Agent_policy). */
const USER_AGENT = "PauseAI UK (https://pauseai.uk)";

/** What `url` answers, as JSON: TheyWorkForYou's people data, or the query service, asked as `init` says. */
export async function wikidataJson(url: string, init: RequestInit = {}): Promise<unknown> {
  const res = await outsideFetch(WIKIDATA, url, {
    ...init,
    headers: { Accept: "application/sparql-results+json, application/json", "User-Agent": USER_AGENT, ...init.headers },
    cache: "no-store",
  });
  if (!res.ok) throw refusal("wikidata", res, { asked: url });
  return outsideJson("wikidata", res);
}

/** The answer to a query sent to Wikidata's query service, at `url`. */
export async function wikidataAnswer(url: string, sparql: string): Promise<unknown> {
  return wikidataJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ query: sparql }).toString(),
  });
}

import "server-only";
import { wikidataFake } from "@/lib/server/fixtures/fakes/wikidata";
import { type Ask, OutsideBinding } from "./outside-binding.server";
import type { Shape } from "./outside-failure.server";

class Wikidata extends OutsideBinding {
  readonly service = "wikidata";
  readonly hosts = ["query.wikidata.org", "raw.githubusercontent.com"];
  readonly fake = wikidataFake;
  readonly keyFrom = null;
}

const wikidata = new Wikidata();

// Wikidata's query service, and TheyWorkForYou's people data on GitHub, no
// key needed. lib/politicians/wikidata.ts knows their addresses, writes the
// queries, and says what shape each answer is and reads it; this fetches them.

/**
 * What `url` answers, as JSON of `shape`: TheyWorkForYou's people data, or the query
 * service, asked as `init` says, saying who we are, as Wikidata asks of
 * every client (https://meta.wikimedia.org/wiki/User-Agent_policy).
 */
export async function wikidataJson<T>(url: string, shape: Shape<T>, init: Ask = {}): Promise<T> {
  const res = await wikidata.ask(url, {
    ...init,
    asked: url,
    headers: {
      Accept: "application/sparql-results+json, application/json",
      "User-Agent": await wikidata.introduction(),
      ...init.headers,
    },
    cache: "no-store",
  });
  return wikidata.json(res, shape, url);
}

/** The answer to a query sent to Wikidata's query service, at `url`, of `shape`. */
export async function wikidataAnswer<T>(url: string, shape: Shape<T>, sparql: string): Promise<T> {
  return wikidataJson(url, shape, {
    method: "POST",
    // A query, sent as a POST as it's too long for an address.
    repeat: "reads",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ query: sparql }).toString(),
  });
}

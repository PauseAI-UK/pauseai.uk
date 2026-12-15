import "server-only";
import { parliamentFake } from "@/lib/server/fixtures/fakes/parliament";
import { OutsideBinding } from "./outside-binding.server";

// Parliament's Members Data Platform and Members API, and its API for
// motions, no key needed. lib/politicians/parliament.ts and lib/asks/edm.ts
// know their paths and read their answers; this fetches them.

class Parliament extends OutsideBinding {
  readonly service = "parliament";
  readonly hosts = ["data.parliament.uk", "members-api.parliament.uk", "oralquestionsandmotions-api.parliament.uk"];
  readonly fake = parliamentFake;
  readonly keyFrom = null;
}

const parliament = new Parliament();

// The Members API answers 429 when asked too much at once: each request is
// asked again, as outsideFetch does, up to this many times in all.
const ATTEMPTS = 5;

/** What one of Parliament's APIs answers at `url`, as JSON, past the byte-order mark the Members Data Platform starts with. */
export async function parliamentJson(url: string): Promise<unknown> {
  const res = await parliament.ask(url, {
    asked: url,
    headers: { Accept: "application/json" },
    cache: "no-store",
    retries: ATTEMPTS - 1,
  });
  return parliament.json(res);
}

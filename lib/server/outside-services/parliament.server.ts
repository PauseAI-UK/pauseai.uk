import "server-only";
import { parliamentFake } from "@/lib/server/fixtures/fakes/parliament";
import { OutsideBinding } from "./outside-binding.server";
import type { Shape } from "./outside-failure.server";

// Parliament's Members Data Platform and Members API, and its API for
// motions, no key needed. lib/politicians/parliament.ts and lib/asks/edm.ts
// know their paths, the shape of each answer and how to read it; this fetches them.

class Parliament extends OutsideBinding {
  readonly service = "parliament";
  readonly hosts = ["data.parliament.uk", "members-api.parliament.uk", "oralquestionsandmotions-api.parliament.uk"];
  readonly fake = parliamentFake;
  readonly keyFrom = null;
}

const parliament = new Parliament();

/** What one of Parliament's APIs answers at `url`, as JSON of `shape`, past the byte-order mark the Members Data Platform starts with. */
export async function parliamentJson<T>(url: string, shape: Shape<T>): Promise<T> {
  const res = await parliament.ask(url, {
    asked: url,
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  return parliament.json(res, shape, url);
}

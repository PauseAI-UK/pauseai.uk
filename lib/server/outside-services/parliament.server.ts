import "server-only";
import { refusal } from "./outside-failure.server";
import { parliamentFake } from "@/lib/server/fixtures/fakes/parliament";
import { outsideFetch, type Outside } from "./outside-fetch.server";

const PARLIAMENT: Outside = { service: "parliament", fake: parliamentFake };

// Parliament's Members Data Platform and Members API, and its API for
// motions, no key needed. lib/politicians/parliament.ts and lib/asks/edm.ts
// know their paths and read their answers; this fetches them.

// The Members API answers 429 when asked too much at once: each request is
// asked again, as outsideFetch does, up to this many times in all.
const ATTEMPTS = 5;

/** What one of Parliament's APIs answers at `url`, as JSON. */
export async function parliamentJson(url: string): Promise<unknown> {
  const res = await outsideFetch(PARLIAMENT, url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    retries: ATTEMPTS - 1,
  });
  if (!res.ok) throw refusal("parliament", res, { asked: url });
  // The Members Data Platform starts its JSON with a byte-order mark.
  return JSON.parse((await res.text()).replace(/^﻿/, ""));
}

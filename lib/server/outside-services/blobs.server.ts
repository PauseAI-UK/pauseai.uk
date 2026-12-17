import "server-only";
import { config } from "@/lib/server/config.server";
import { getStore } from "@netlify/blobs";
import { blobsFake } from "@/lib/server/fixtures/fakes/blobs";
import { methodOf, OutsideBinding } from "./outside-binding.server";

class Blobs extends OutsideBinding {
  readonly service = "blobs";
  /** Netlify's, which its client chooses. */
  readonly hosts = null;
  readonly fake = blobsFake;
  /** Netlify gives a deployed function its credentials in the environment, which its client reads. */
  readonly keyFrom = null;
}

const blobs = new Blobs();

// The only file that uses Netlify Blobs: the replies to our letters, each
// message kept whole, gzipped. The client takes its fetch, so its requests
// are the binding's, and a fixture build's are answered by
// lib/server/fixtures/fakes/blobs.ts. A 404 is the client's to read, as a
// message that isn't there.

/** The store of the messages in our letters' threads. */
const LETTER_REPLIES = "letter-replies";

/** Where a fixture build's store is, which only the fixtures answer. */
const FIXTURE_BLOBS_URL = "https://blobs.fixture.invalid";

function store() {
  const fixtures = config.fixtures;
  return getStore({
    name: LETTER_REPLIES,
    // The client always asks with the URL as a string.
    // Writing or deleting a key again leaves it the same.
    fetch: (url, { method, ...init } = {}) =>
      blobs.ask(String(url), { ...init, ...methodOf(method, "same-result"), answers: [404] }),
    ...(fixtures && { siteID: "fixture", token: "fixture", edgeURL: FIXTURE_BLOBS_URL }),
  });
}

/** Keeps a message, gzipped, under `key`. */
export async function saveLetterReply(key: string, gzipped: Buffer): Promise<void> {
  await store().set(key, new Uint8Array(gzipped).buffer);
}

/** A message kept under `key`, gzipped; undefined if there's none. */
export async function letterReply(key: string): Promise<Buffer | undefined> {
  const data = await store().get(key, { type: "arrayBuffer" });
  return data ? Buffer.from(data) : undefined;
}

/** Deletes the message kept under `key`, if there is one. */
export async function deleteLetterReply(key: string): Promise<void> {
  await store().delete(key);
}

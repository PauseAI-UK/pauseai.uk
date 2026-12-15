import "server-only";
import { readJsonIfAny } from "@/lib/server/json.server";
import { notSet, type OutsideFailure, outsideJson, refusal, retryAfterOf } from "./outside-failure.server";
import { lumaFake } from "@/lib/server/fixtures/fakes/luma";
import { outsideFetch, type Outside } from "./outside-fetch.server";
import { problem } from "../problems.server";
import { lumaProblems } from "@/lib/server/outside-services/luma-copy";

const LUMA: Outside = { service: "luma", fake: lumaFake };

// One page of a list from Luma's official API (the organisation's key,
// scoped to its calendar), for the import, which pages through events, guests and
// contacts. Luma allows 200 requests a minute, shared with the site's own
// fetches, answers 429 beyond that, and says in every response how many are
// left. Pages are capped at 50.

/** The most entries a page can hold. */
export const LUMA_PAGE_SIZE = 50;

export type LumaPage<T> = {
  entries: T[];
  /** The cursor for the next page, if there is one. */
  nextCursor?: string;
  /** Requests left in this minute, by Luma's x-ratelimit-remaining header, when it sends one. */
  remaining?: number;
};

/**
 * Luma's own code on a failure for an address that isn't one of the
 * calendar's contacts. Its 404 for one says so only in its message, unlike
 * the plain "Not found." of a 404 for a path it doesn't know.
 */
export const LUMA_NOT_A_CONTACT = "not-a-contact";

/**
 * The failure for Luma's answer to `path` that isn't ok, with the message
 * its answer gave, if it gave one: rate-limited for a 429, to wait as its
 * Retry-After says or a minute.
 */
async function lumaRefusal(res: Response, path: string): Promise<OutsideFailure> {
  if (res.status === 429) {
    const retryAfter = retryAfterOf(res) || 60;
    return refusal("luma", res, { retryAfter, message: `Luma's rate limit reached: retry after ${retryAfter}s` });
  }
  const body = (await readJsonIfAny(res)) as { message?: unknown } | null | undefined;
  const said = typeof body?.message === "string" ? body.message : undefined;
  const notAContact = res.status === 404 && /couldn.t find that contact/i.test(said ?? "");
  return refusal("luma", res, { asked: path, said, ...(notAContact && { serviceCode: LUMA_NOT_A_CONTACT }) });
}

/**
 * The organisation's key to Luma, if it has one. The key store is loaded
 * when it's first asked, not imported: the public pages' events import this
 * binding, and the gallery's browser tests bundle them, where there's no
 * database to load.
 */
export async function lumaKeyIfAny(): Promise<string | undefined> {
  const { organisationKey } = await import("@/lib/server/organisation-keys.server");
  return organisationKey("luma");
}

/**
 * The organisation's key to Luma, for what a public page shows of Luma: a
 * pasted one that can't be decrypted is reported and taken as none, so the
 * page leaves Luma out rather than failing, and its build with it.
 */
export async function lumaKeyForPage(): Promise<string | undefined> {
  const { UnreadableKey } = await import("@/lib/server/organisation-keys.server");
  try {
    return await lumaKeyIfAny();
  } catch (error) {
    if (!(error instanceof UnreadableKey)) throw error;
    problem(lumaProblems.lumaKeyUnreadable(), error);
    return undefined;
  }
}

/** The organisation's key to Luma, or throws without one. */
async function lumaKey(): Promise<string> {
  const key = await lumaKeyIfAny();
  if (!key) throw notSet("luma", "Luma's key");
  return key;
}

/**
 * Fetches `path` with `params`: its JSON, and the requests left in this
 * minute when Luma says. Uncached, unless `revalidate` says how many seconds
 * Next may keep the answer. Throws an OutsideFailure: rate-limited on a
 * 429, by its status on any other answer that isn't ok, refused for one
 * that's ok but isn't JSON, and unauthorised for a missing key.
 */
export async function lumaGet<T>(
  path: string,
  params: URLSearchParams,
  revalidate?: number,
): Promise<{ data: T; remaining?: number }> {
  const res = await outsideFetch(LUMA, `https://public-api.luma.com${path}?${params}`, {
    headers: { "x-luma-api-key": await lumaKey(), accept: "application/json" },
    ...(revalidate === undefined ? { cache: "no-store" } : { next: { revalidate } }),
  });
  if (!res.ok) throw await lumaRefusal(res, path);
  return { data: (await outsideJson("luma", res)) as T, remaining: remainingOf(res) };
}

/** The requests left in this minute, by Luma's x-ratelimit-remaining header, which it sends on a 404 too. */
function remainingOf(res: Response): number | undefined {
  const remaining = res.headers.get("x-ratelimit-remaining");
  return remaining === null ? undefined : Number(remaining);
}

/**
 * Fetches `path` with `params`, uncached, as lumaGet does, but answers null
 * for a 404, as for something Luma doesn't have, with the requests left in
 * this minute either way. Throws as lumaGet does for any other failure.
 */
export async function lumaGetIfFound<T>(
  path: string,
  params: URLSearchParams,
): Promise<{ data: T | null; remaining?: number }> {
  const res = await outsideFetch(LUMA, `https://public-api.luma.com${path}?${params}`, {
    headers: { "x-luma-api-key": await lumaKey(), accept: "application/json" },
    cache: "no-store",
  });
  if (res.status === 404) return { data: null, remaining: remainingOf(res) };
  if (!res.ok) throw await lumaRefusal(res, path);
  return { data: (await outsideJson("luma", res)) as T, remaining: remainingOf(res) };
}

/** Fetches one page of `path` with `params`, as lumaGet does, as raw entries. */
export async function lumaList<T>(path: string, params: URLSearchParams, revalidate?: number): Promise<LumaPage<T>> {
  const { data, remaining } = await lumaGet<{ entries?: T[]; has_more?: boolean; next_cursor?: string }>(
    path,
    params,
    revalidate,
  );
  return {
    entries: data.entries ?? [],
    nextCursor: data.has_more && data.next_cursor ? data.next_cursor : undefined,
    remaining,
  };
}

/**
 * Posts `body` to `path`: Luma's JSON answer. Throws as lumaGet does, for a
 * missing key, a 429 or any other answer that isn't ok.
 */
export async function lumaPost<T>(path: string, body: unknown): Promise<T> {
  const res = await outsideFetch(LUMA, `https://public-api.luma.com${path}`, {
    method: "POST",
    headers: { "x-luma-api-key": await lumaKey(), "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw await lumaRefusal(res, path);
  return (await outsideJson("luma", res)) as T;
}

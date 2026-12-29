import "server-only";
import { z } from "zod";
import { parseJsonIfAny } from "@/lib/server/json.server";
import { type OutsideFailure, refusal, retryAfterOf, type Shape } from "./outside-failure.server";
import { lumaFake } from "@/lib/server/fixtures/fakes/luma";
import { type Ask, OutsideBinding, type Repeat } from "./outside-binding.server";

// Luma's binding: its official API, with the organisation's key, scoped to
// its calendar, and the data an event's page on luma.com loads, which needs
// none. Here, one page of a list from the official API, for the import,
// which pages through events, guests and contacts. Luma allows 200 requests
// a minute, shared with the site's own fetches, answers 429 beyond that, and
// says in every response how many are left. Pages are capped at 50.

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

/** What Luma's JSON says of a failure. */
const FAILURE = z.object({ message: z.string() });

/** A page of one of Luma's lists: its entries, each of the shape `entry`, whether there's another page, and where it starts. */
const pageOf = <T>(entry: Shape<T>) =>
  z
    .object({
      entries: z.array(entry),
      has_more: z.boolean(),
      /** None on the last page, or for a list that comes whole. */
      next_cursor: z.string().optional(),
    })
    .refine((page) => !page.has_more || page.next_cursor, {
      path: ["next_cursor"],
      message: "missing, though there's another page",
    });

/** Where Luma's official API is. */
const API = "https://public-api.luma.com";

class Luma extends OutsideBinding {
  readonly service = "luma";
  readonly hosts = ["public-api.luma.com", "api.lu.ma"];
  readonly fake = lumaFake;
  readonly keyFrom = { organisation: "luma" } as const;

  /**
   * The failure for Luma's answer that isn't ok, with what it said: the
   * message of its JSON, or the start of an answer that isn't JSON. Rate-limited for a 429,
   * to wait as its Retry-After says or a minute.
   */
  override async refusal(res: Response, _url: string, { asked }: Ask): Promise<OutsideFailure> {
    if (res.status === 429) {
      const retryAfter = retryAfterOf(res) ?? 60;
      return refusal("luma", res, { retryAfter, message: `Luma's rate limit reached: retry after ${retryAfter}s` });
    }
    const text = await res.text();
    const body = parseJsonIfAny(text);
    const said = body === undefined ? text.slice(0, 300) || undefined : FAILURE.safeParse(body).data?.message;
    const notAContact = res.status === 404 && /couldn.t find that contact/i.test(said ?? "");
    return refusal("luma", res, { asked, said, ...(notAContact && { serviceCode: LUMA_NOT_A_CONTACT }) });
  }

  /** What the official API answers at `path`, with the organisation's key, asked as `ask` says. */
  async api(path: string, ask: Ask = {}): Promise<Response> {
    return this.ask(`${API}${path}`, {
      ...ask,
      headers: { "x-luma-api-key": await this.key(), accept: "application/json", ...ask.headers },
    });
  }
}

/** Luma, as every Luma binding file asks it. */
export const luma = new Luma();

/**
 * Fetches `path` with `params`: its JSON, as `shape` describes it, and the requests left in this
 * minute when Luma says. Uncached, unless `revalidate` says how many seconds
 * Next may keep the answer. Throws an OutsideFailure: rate-limited on a
 * 429, by its status on any other answer that isn't ok, refused for one
 * that's ok but isn't JSON of that shape, and unauthorised for a missing key.
 */
export async function lumaGet<T>(
  path: string,
  shape: Shape<T>,
  params: URLSearchParams,
  revalidate?: number,
): Promise<{ data: T; remaining?: number }> {
  const res = await luma.api(`${path}?${params}`, {
    asked: path,
    ...(revalidate === undefined ? { cache: "no-store" } : { next: { revalidate } }),
  });
  return { data: await luma.json(res, shape, path), remaining: remainingOf(res) };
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
  shape: Shape<T>,
  params: URLSearchParams,
): Promise<{ data: T | null; remaining?: number }> {
  const res = await luma.api(`${path}?${params}`, { asked: path, cache: "no-store", answers: [404] });
  if (res.status === 404) return { data: null, remaining: remainingOf(res) };
  return { data: await luma.json(res, shape, path), remaining: remainingOf(res) };
}

/** Fetches one page of `path` with `params`, as lumaGet does: its entries, each of the shape `entry`. */
export async function lumaList<T>(
  path: string,
  entry: Shape<T>,
  params: URLSearchParams,
  revalidate?: number,
): Promise<LumaPage<T>> {
  const { data, remaining } = await lumaGet(path, pageOf(entry), params, revalidate);
  return { entries: data.entries, nextCursor: data.has_more ? data.next_cursor : undefined, remaining };
}

/**
 * Posts `body` to `path`, which does what `repeat` says when it's sent
 * twice: Luma's JSON answer, as `shape` describes it. Throws as lumaGet does, for a missing key, a
 * 429 or any other answer that isn't ok.
 */
export async function lumaPost<T>(path: string, shape: Shape<T>, body: unknown, repeat: Repeat): Promise<T> {
  const res = await luma.api(path, {
    asked: path,
    method: "POST",
    repeat,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  return luma.json(res, shape, path);
}

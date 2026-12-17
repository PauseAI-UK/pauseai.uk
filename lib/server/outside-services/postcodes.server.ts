import "server-only";
import type { FormResult } from "@/lib/form-result";
import type { Place } from "@/lib/site-events";
import { postcodesFake } from "@/lib/server/fixtures/fakes/postcodes";
import { type Ask, OutsideBinding } from "./outside-binding.server";
import { orFallback } from "./fallback.server";
import { postcodesProblems } from "@/lib/server/outside-services/postcodes-copy";

class Postcodes extends OutsideBinding {
  readonly service = "postcodes";
  readonly hosts = ["api.postcodes.io"];
  readonly fake = postcodesFake;
  readonly keyFrom = null;

  /**
   * postcodes.io's status and JSON at `path`, its JSON null for a 404, which
   * `ask` may take as an answer. A refusal's words never say the path, which
   * can be someone's postcode.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- as json() gives it, for the caller to read.
  async answer(path: string, ask: Ask = {}): Promise<{ status: number; data: any }> {
    const res = await this.ask(`https://api.postcodes.io/${path}`, ask);
    return { status: res.status, data: res.status === 404 ? null : await this.json(res) };
  }
}

const postcodes = new Postcodes();

// postcodes.io: the UK's open postcode API, no key needed. It gives the
// constituency's name and its official code; politicians' code takes the
// official name for the code (lib/politicians/constituencies.ts), since
// postcodes.io spells some differently. And where the postcode is, for
// suggesting events nearby.

/** A postcode's constituency as postcodes.io has it: its name there, and its official code, if it gives one. */
export type PostcodeConstituency = { name: string; code?: string };

export type ConstituencyResult = FormResult<
  "not-found" | "no-constituency" | "failed",
  { constituency: PostcodeConstituency; place?: Place }
>;

/** A postcode's constituency in postcodes.io's result; null for none. */
function constituencyOf(result: Record<string, unknown> | undefined): PostcodeConstituency | null {
  const name = result?.parliamentary_constituency;
  if (typeof name !== "string" || !name) return null;
  const code = (result!.codes as Record<string, unknown> | undefined)?.parliamentary_constituency;
  return typeof code === "string" ? { name, code } : { name };
}

export async function constituencyForPostcode(postcode: string): Promise<ConstituencyResult> {
  return orFallback(postcodesProblems.postcodesDown(), { ok: false, reason: "failed" }, async () => {
    const { status, data } = await postcodes.answer(`postcodes/${encodeURIComponent(postcode)}`, { answers: [404] });
    if (status === 404) return { ok: false, reason: "not-found" };
    const constituency = constituencyOf(data?.result);
    if (!constituency) return { ok: false, reason: "no-constituency" };
    const { latitude, longitude } = data.result;
    const place = typeof latitude === "number" && typeof longitude === "number" ? { latitude, longitude } : undefined;
    return {
      ok: true,
      constituency,
      ...(place && { place }),
    };
  });
}

export type PostcodePlaceResult = FormResult<"not-found" | "failed", { place: Place; name: string }>;

/**
 * Where a postcode is, and its district's name ("Westminster"), for events
 * near it. The first half of one, an outcode ("M1"), will do: postcodes.io
 * gives its middle and the districts it reaches into, and we name the first.
 * Without a district, the name is the postcode as typed.
 */
export async function placeForPostcode(postcode: string): Promise<PostcodePlaceResult> {
  const code = postcode.trim();
  return orFallback(postcodesProblems.postcodesDown(), { ok: false, reason: "failed" }, async () => {
    const full = await placeAt(`postcodes/${encodeURIComponent(code)}`, code);
    if (full.ok || full.reason === "failed") return full;
    return await placeAt(`outcodes/${encodeURIComponent(code)}`, code);
  });
}

async function placeAt(path: string, code: string): Promise<PostcodePlaceResult> {
  const { status, data } = await postcodes.answer(path, { answers: [404] });
  if (status === 404) return { ok: false, reason: "not-found" };
  const result = data?.result;
  const { latitude, longitude } = result ?? {};
  if (typeof latitude !== "number" || typeof longitude !== "number") return { ok: false, reason: "not-found" };
  const district = [result.admin_district].flat()[0];
  return {
    ok: true,
    place: { latitude, longitude },
    name: typeof district === "string" && district ? district : code.toUpperCase(),
  };
}

/** Where a postcode or town is: its point, its name (a council area, or the town), and its region, a nation, if one of ours. */
export type FoundPlace = {
  latitude: number;
  longitude: number;
  place: string;
  region: string | null;
  /** A postcode's constituency, from a bulk lookup; a town has none. */
  constituency?: PostcodeConstituency | null;
};

/** postcodes.io's nation, as the site names them ("northern-ireland"); null for one outside the four. */
function nation(country: unknown): string | null {
  const names: Record<string, string> = {
    England: "england",
    Scotland: "scotland",
    Wales: "wales",
    "Northern Ireland": "northern-ireland",
  };
  return typeof country === "string" ? (names[country] ?? null) : null;
}

/** How many postcodes postcodes.io looks up at once: more, and it refuses the lot. */
export const POSTCODES_AT_ONCE = 100;

/**
 * Where each of up to POSTCODES_AT_ONCE postcodes is, in one request: a
 * place, or null for one postcodes.io doesn't know. Throws if the request
 * fails, so nothing is recorded as unknown that wasn't.
 */
export async function placesForPostcodes(codes: string[]): Promise<Map<string, FoundPlace | null>> {
  const { data } = await postcodes.answer("postcodes", {
    method: "POST",
    // It only looks the postcodes up, though it's a POST, as they're too many for an address.
    repeat: "reads",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ postcodes: codes }),
  });
  const results: { query: string; result: Record<string, unknown> | null }[] = data?.result;
  return new Map(
    results.map(({ query, result }) => [
      query,
      result && typeof result.latitude === "number" && typeof result.longitude === "number"
        ? {
            latitude: result.latitude,
            longitude: result.longitude,
            place: String(result.admin_district ?? query),
            region: nation(result.country),
            constituency: constituencyOf(result),
          }
        : null,
    ]),
  );
}

/**
 * The first half of a postcode ("SE15"), at postcodes.io's outcodes: its
 * middle and the first district it reaches into, or null for one it doesn't
 * know. It spans constituencies, so it has none. Throws if the request fails.
 */
export async function placeForOutcode(outcode: string): Promise<FoundPlace | null> {
  const { status, data } = await postcodes.answer(`outcodes/${encodeURIComponent(outcode)}`, { answers: [404] });
  if (status === 404) return null;
  const result = data?.result;
  if (typeof result?.latitude !== "number" || typeof result?.longitude !== "number") return null;
  return {
    latitude: result.latitude,
    longitude: result.longitude,
    place: String([result.admin_district].flat()[0] ?? outcode),
    region: nation([result.country].flat()[0]),
    constituency: null,
  };
}

/**
 * A town or city by its name, at postcodes.io's places (Ordnance Survey's
 * names): the first city or town of that name, as a village can share it,
 * else the first place of any kind; null for none. Throws if the request
 * fails.
 */
export async function placeNamed(name: string): Promise<FoundPlace | null> {
  const { data } = await postcodes.answer(`places?q=${encodeURIComponent(name)}&limit=10`);
  const places: Record<string, unknown>[] = data?.result ?? [];
  const best = places.find((p) => p.local_type === "City" || p.local_type === "Town") ?? places[0];
  if (!best || typeof best.latitude !== "number" || typeof best.longitude !== "number") return null;
  return {
    latitude: best.latitude,
    longitude: best.longitude,
    place: String(best.name_1),
    region: nation(best.country),
  };
}

/**
 * What staff typed to find supporters near: a postcode, the first half of
 * one, or a town; null for none of those, or "failed" if postcodes.io
 * couldn't be asked.
 */
export async function placeFor(text: string): Promise<FoundPlace | null | "failed"> {
  const postcode = await placeForPostcode(text);
  if (postcode.ok) return { ...postcode.place, place: postcode.name, region: null };
  if (postcode.reason === "failed") return "failed";
  return orFallback(postcodesProblems.postcodesDown(), "failed", async () => {
    return await placeNamed(text.trim());
  });
}

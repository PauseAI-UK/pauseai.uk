import "server-only";
import { z } from "zod";
import type { FormResult } from "@/lib/form-result";
import type { Place } from "@/lib/site-events";
import { postcodesFake } from "@/lib/server/fixtures/fakes/postcodes";
import { type Ask, OutsideBinding } from "./outside-binding.server";
import { orFallback } from "./fallback.server";
import type { Shape } from "./outside-failure.server";
import { postcodesProblems } from "@/lib/server/outside-services/postcodes-copy";

class Postcodes extends OutsideBinding {
  readonly service = "postcodes";
  readonly hosts = ["api.postcodes.io"];
  readonly fake = postcodesFake;
  readonly keyFrom = null;

  /**
   * postcodes.io's result at `path`, of the shape `result`, or null for a
   * 404, which `ask` may take as an answer. A failure's words never say the
   * path, which can be someone's postcode.
   */
  async result<T>(path: string, result: Shape<T>, ask: Ask = {}): Promise<T | null> {
    const res = await this.ask(`https://api.postcodes.io/${path}`, ask);
    return res.status === 404 ? null : (await this.json(res, z.object({ result }))).result;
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

/** A postcode, as far as we read it (https://postcodes.io/docs/postcode/lookup). The Channel Islands' and the Isle of Man's have no point and no constituency. */
const POSTCODE = z.object({
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  admin_district: z.string().nullable(),
  country: z.string(),
  parliamentary_constituency: z.string().nullable(),
  codes: z.object({ parliamentary_constituency: z.string().nullable() }),
});

/** The first half of a postcode, as far as we read it: its middle, and every district and nation it reaches into. */
const OUTCODE = z.object({
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  admin_district: z.array(z.string()),
  country: z.array(z.string()),
});

/** The point of what postcodes.io answered, or undefined for one without. */
function pointOf({ latitude, longitude }: { latitude: number | null; longitude: number | null }): Place | undefined {
  return latitude === null || longitude === null ? undefined : { latitude, longitude };
}

/** A postcode's constituency in postcodes.io's result; null for none. */
function constituencyOf(result: z.infer<typeof POSTCODE>): PostcodeConstituency | null {
  const name = result.parliamentary_constituency;
  if (!name) return null;
  const code = result.codes.parliamentary_constituency;
  return code ? { name, code } : { name };
}

export async function constituencyForPostcode(postcode: string): Promise<ConstituencyResult> {
  return orFallback(postcodesProblems.postcodesDown(), { ok: false, reason: "failed" }, async () => {
    const found = await postcodes.result(`postcodes/${encodeURIComponent(postcode)}`, POSTCODE, { answers: [404] });
    if (!found) return { ok: false, reason: "not-found" };
    const constituency = constituencyOf(found);
    if (!constituency) return { ok: false, reason: "no-constituency" };
    const place = pointOf(found);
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
    const asked = encodeURIComponent(code);
    const full = await postcodes.result(`postcodes/${asked}`, POSTCODE, { answers: [404] });
    const place = full && pointOf(full);
    if (place) return { ok: true, place, name: full.admin_district || code.toUpperCase() };
    const half = await postcodes.result(`outcodes/${asked}`, OUTCODE, { answers: [404] });
    const middle = half && pointOf(half);
    if (middle) return { ok: true, place: middle, name: half.admin_district[0] || code.toUpperCase() };
    return { ok: false, reason: "not-found" };
  });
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
function nation(country: string | undefined): string | null {
  const names: Record<string, string> = {
    England: "england",
    Scotland: "scotland",
    Wales: "wales",
    "Northern Ireland": "northern-ireland",
  };
  return names[country ?? ""] ?? null;
}

/** How many postcodes postcodes.io looks up at once: more, and it refuses the lot. */
export const POSTCODES_AT_ONCE = 100;

/** What a bulk lookup answers: each postcode as it was sent, and what it is, or null for one postcodes.io doesn't know. */
const LOOKED_UP = z.array(z.object({ query: z.string(), result: POSTCODE.nullable() }));

/**
 * Where each of up to POSTCODES_AT_ONCE postcodes is, in one request: a
 * place, or null for one postcodes.io doesn't know. Throws if the request
 * fails, so nothing is recorded as unknown that wasn't.
 */
export async function placesForPostcodes(codes: string[]): Promise<Map<string, FoundPlace | null>> {
  const results = await postcodes.result("postcodes", LOOKED_UP, {
    method: "POST",
    // It only looks the postcodes up, though it's a POST, as they're too many for an address.
    repeat: "reads",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ postcodes: codes }),
  });
  return new Map(
    results!.map(({ query, result }) => {
      const point = result && pointOf(result);
      return [
        query,
        point
          ? {
              ...point,
              place: result.admin_district ?? query,
              region: nation(result.country),
              constituency: constituencyOf(result),
            }
          : null,
      ];
    }),
  );
}

/**
 * The first half of a postcode ("SE15"), at postcodes.io's outcodes: its
 * middle and the first district it reaches into, or null for one it doesn't
 * know. It spans constituencies, so it has none. Throws if the request fails.
 */
export async function placeForOutcode(outcode: string): Promise<FoundPlace | null> {
  const found = await postcodes.result(`outcodes/${encodeURIComponent(outcode)}`, OUTCODE, { answers: [404] });
  const point = found && pointOf(found);
  if (!point) return null;
  return {
    ...point,
    place: found.admin_district[0] ?? outcode,
    region: nation(found.country[0]),
    constituency: null,
  };
}

/** A place of Ordnance Survey's names, as far as we read it (https://postcodes.io/docs/place/query). */
const NAMED_PLACE = z.object({
  name_1: z.string(),
  local_type: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  country: z.string(),
});

/**
 * A town or city by its name, at postcodes.io's places (Ordnance Survey's
 * names): the first city or town of that name, as a village can share it,
 * else the first place of any kind; null for none. Throws if the request
 * fails.
 */
export async function placeNamed(name: string): Promise<FoundPlace | null> {
  const places = await postcodes.result(`places?q=${encodeURIComponent(name)}&limit=10`, z.array(NAMED_PLACE));
  const best = places!.find((p) => p.local_type === "City" || p.local_type === "Town") ?? places![0];
  if (!best) return null;
  return {
    latitude: best.latitude,
    longitude: best.longitude,
    place: best.name_1,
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

// The cities of a country that match what someone has typed, for a form of
// Safe AI Alliance US's that asks someone their city (OfferedCity,
// lib/supporters/cities.ts), asked again as they type. In its folder, beside
// its page, as its sign-up's route is (../register/route.ts). It takes a
// country's code and the words typed, names no one and keeps nothing.
import { NextResponse, type NextRequest } from "next/server";
import type { CitiesOffered } from "@/lib/supporters/cities";
import { findCities } from "@/lib/supporters/cities.server";

/** The most of what's typed that's read: longer than any city's name. */
const LONGEST = 100;

/**
 * How long a browser, and a CDN, may keep an answer: the list changes only
 * with a deploy, and the same few letters are typed by many.
 */
const CACHE = "public, max-age=3600, s-maxage=86400";

/** Answers `{ cities }` for `?country=DE&q=ber`: none for a country the list hasn't, or nothing typed. */
export function GET(request: NextRequest) {
  const asked = request.nextUrl.searchParams;
  const found = findCities(asked.get("country") ?? "", (asked.get("q") ?? "").slice(0, LONGEST));
  return NextResponse.json<CitiesOffered>(
    { cities: found.map(({ id, name, english, region }) => ({ id, name, english, region })) },
    { headers: { "Cache-Control": CACHE } },
  );
}

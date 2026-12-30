import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { CitiesOffered } from "./cities";
import { findCities } from "./cities.server";

// The cities of a country that match what someone has typed, for the March to
// Freeze AI's form, which asks someone their city (OfferedCity), asked again
// as they type, as each site's route that answers it does. It takes a
// country's code and the words typed, names no one, and keeps nothing of what
// it's sent.

/** The most of what's typed that's read: longer than any city's name. */
const LONGEST = 100;

/**
 * Answers `{ cities }` for `?country=DE&q=ber`: none for a country the list
 * hasn't, or nothing typed. Nothing keeps an answer: a CDN would keep the
 * first for every query (tests/checks/cached-routes.test.ts), and what's
 * typed seldom repeats.
 */
export function answerCities(request: NextRequest): NextResponse<CitiesOffered> {
  const asked = request.nextUrl.searchParams;
  const found = findCities(asked.get("country") ?? "", (asked.get("q") ?? "").slice(0, LONGEST));
  return NextResponse.json<CitiesOffered>(
    { cities: found.map(({ id, name, english, region }) => ({ id, name, english, region })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

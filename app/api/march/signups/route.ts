// How many are going to the March to Freeze AI in every city, which PauseAI
// UK's next march is one of, for the sign-up's count to keep up with
// while the page is open (useMarchSignups).
import { NextResponse } from "next/server";
import { freezeSignupCount } from "@/lib/events/march.server";

/** How long a CDN may serve the answer, the same minute Luma's count is cached for. */
const MAX_AGE = 60;

/** Answers `{ count }`, null when Luma can't say. */
export async function GET() {
  return NextResponse.json(
    { count: await freezeSignupCount() },
    { headers: { "Cache-Control": `public, s-maxage=${MAX_AGE}, stale-while-revalidate=${MAX_AGE}` } },
  );
}

// How many are going to the March to Freeze AI, in every city, for its page's count to
// keep up with while it's open (MarchSignups). In Safe AI Alliance US's folder,
// beside its page, as its sign-up's route is (../register/route.ts).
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

import { NextResponse, type NextRequest } from "next/server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { newNightsLink } from "@/lib/conferences/beds.server";
import { config } from "@/lib/server/config.server";
import { currentSite } from "@/lib/site-url.server";

// Development only: in a fixture build, a conference's sign-ups link here for
// each approved bed. This makes a fresh link to the sign-up's nights form, as
// the email approving its bed carries, and goes to it. Anywhere else it
// doesn't exist: a 404.
export async function GET(request: NextRequest) {
  await requireStaff("supporters/people");
  const here = await currentSite();
  const signup = Number(request.nextUrl.searchParams.get("signup"));
  if (!config.fixtures || !Number.isSafeInteger(signup) || signup < 1) return new NextResponse(null, { status: 404 });
  const path = await newNightsLink(signup);
  return path ? NextResponse.redirect(here.url(path), 303) : new NextResponse(null, { status: 404 });
}

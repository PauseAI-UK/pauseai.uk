import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { backPath, GMAIL_CALLBACK_PATH, GMAIL_STATE_COOKIE } from "@/lib/email/gmail-connect";
import { lettersInbox } from "@/lib/letters/letters-inbox.server";
import { gmailConsentUrl } from "@/lib/server/outside-services/gmail.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { currentSite } from "@/lib/site-url.server";

/**
 * Connect Gmail: goes to Google's consent for the staff member's own
 * account, keeping in a cookie a random state, to check it comes back to
 * this browser, and the staff page to go back to (`back`).
 */
export async function GET(request: NextRequest) {
  const { email } = await requireStaff("me");
  const here = await currentSite();
  const state = randomBytes(24).toString("base64url");
  const back = backPath(request.nextUrl.searchParams.get("back"));
  const response = NextResponse.redirect(
    // The letters inbox asks to label and trash its mail too (lib/letters/letters-inbox-reading.server.ts, erasure).
    gmailConsentUrl(email, here.url(GMAIL_CALLBACK_PATH).href, state, email === lettersInbox()),
    303,
  );
  response.cookies.set({
    name: GMAIL_STATE_COOKIE,
    value: JSON.stringify({ state, back }),
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/staff/api/gmail",
    maxAge: 15 * 60,
  });
  return response;
}

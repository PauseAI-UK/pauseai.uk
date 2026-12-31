import { staffHref } from "@/lib/staff-links";
import { NextResponse } from "next/server";
import { deleteSession, endSession, requireStaff, sessionId } from "@/lib/accounts/auth.server";
import { endStaffSessions } from "@/lib/accounts/staff-accounts.server";
import { KEEP_COOKIE, LOGIN_PATH, SESSION_COOKIE } from "@/lib/accounts/session";
import { currentSite } from "@/lib/site-url.server";
import { readFormIfAny } from "@/lib/server/json.server";

/** Where ending one of your other sessions goes: back to them, on your own page. */
const SESSIONS_PATH = `${staffHref.me}#sessions`;

/**
 * Ends sessions: a POST, from Log out in the staff navigation, which ends
 * this one; or from the page of your sessions, with `everywhere`, which
 * ends every one of yours, or `session`, which ends that one of yours.
 * Ending this one logs out, to the login page; ending another goes back to
 * the page of them. Ending any but by Log out is logged as "end staff
 * sessions".
 */
export async function POST(request: Request) {
  const { email, token } = await requireStaff("me");
  const here = await currentSite();
  const form = await readFormIfAny(request);
  const session = form?.get("session");
  const one = typeof session === "string" ? session : undefined;
  if (one && one !== sessionId(token)) {
    await endSession(email, one);
    return NextResponse.redirect(here.url(SESSIONS_PATH), 303);
  }
  if (form?.get("everywhere")) await endStaffSessions(email, email);
  else if (one) await endSession(email, one);
  else await deleteSession(token);
  const response = NextResponse.redirect(here.url(LOGIN_PATH), 303);
  response.cookies.delete({ name: SESSION_COOKIE, path: "/staff" });
  response.cookies.delete({ name: KEEP_COOKIE, path: "/staff" });
  return response;
}

import { NextResponse, type NextRequest } from "next/server";
import {
  backPath,
  backWithOutcome,
  GMAIL_CALLBACK_PATH,
  GMAIL_STATE_COOKIE,
  type GmailConnectOutcome,
} from "@/lib/email/gmail-connect";
import { emailProblems } from "@/lib/email/copy";
import { connectGmail } from "@/lib/email/gmail-access.server";
import { parseJsonIfAny } from "@/lib/server/json.server";
import { problem } from "@/lib/server/problems.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { currentSite, type Site } from "@/lib/site-url.server";

/** The state and the page to go back to, kept by the connect route, if the cookie holds them. */
function started(cookie: string | undefined): { state: string; back: string } | undefined {
  const value = parseJsonIfAny(cookie ?? "") as { state?: unknown; back?: string } | null | undefined;
  return typeof value?.state === "string" ? { state: value.state, back: backPath(value.back) } : undefined;
}

/** Connects `email`'s Gmail with `code`, which Google gave to this callback on `here`, saying how it went. */
async function connect(email: string, code: string, here: Site): Promise<GmailConnectOutcome> {
  try {
    const result = await connectGmail(email, code, here.url(GMAIL_CALLBACK_PATH).href);
    return result.connected ? "connected" : result.reason;
  } catch (error) {
    problem(emailProblems.gmailNotConnected(), error);
    return "failed";
  }
}

/**
 * Where Google's consent comes back to: with a code, which connects the
 * staff member's Gmail if the state is the one this browser started with,
 * and the account is their own; or with an error, if they said no. Goes
 * back to the page it started from, saying how it ended.
 */
export async function GET(request: NextRequest) {
  const { email } = await requireStaff("me");
  const here = await currentSite();
  const params = request.nextUrl.searchParams;
  const start = started(request.cookies.get(GMAIL_STATE_COOKIE)?.value);
  const code = params.get("code");
  const outcome: GmailConnectOutcome =
    start && params.get("state") === start.state ? (code ? await connect(email, code, here) : "refused") : "failed";
  const response = NextResponse.redirect(here.url(backWithOutcome(start?.back ?? backPath(null), outcome)), 303);
  response.cookies.delete({ name: GMAIL_STATE_COOKIE, path: "/staff/api/gmail" });
  return response;
}

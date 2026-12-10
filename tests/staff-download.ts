// For the download routes' tests: a GET of a route as Jo, logged in with
// `permissions`. The test mocks next/headers with tests/next-headers.ts.
import { NextRequest } from "next/server";
import { createSession } from "@/lib/accounts/auth.server";
import { requestCookies } from "./next-headers";
import { POLITICIANS_AND_OUTREACH, setStaffPermissions } from "./database";

/** Logs Jo in with `permissions`, and GETs `url` from `route`. */
export async function downloadAs(
  route: (request: NextRequest) => Promise<Response>,
  url: string,
  permissions: readonly string[] = POLITICIANS_AND_OUTREACH,
): Promise<Response> {
  requestCookies.set("staff_session", await createSession("jo@pauseai.uk"));
  await setStaffPermissions("jo@pauseai.uk", permissions);
  return route(new NextRequest(url));
}

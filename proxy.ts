import { NextResponse, type NextRequest } from "next/server";
import {
  KEEP_COOKIE,
  keepCookie,
  loginPath,
  OPEN_STAFF_PATHS,
  SESSION_COOKIE,
  sessionCookie,
  STAFF_PATH_HEADER,
} from "@/lib/accounts/session";
import { hasStaffPages, organisationOfHost } from "@/lib/organisations";
import { redirectFor, redirectsOf } from "@/lib/redirects";
import { isStaffPath, organisationFor, pathInApp, requestHost, servedAtEveryAddress } from "@/lib/site-hosts";
import { siteOf } from "@/lib/site-url.server";

// Turns away anyone on /staff without a session cookie: pages go to the
// login page, staff API routes get a 401. This is only the first, cheap
// check (Next's authentication guide: a cookie, no database). Every staff
// page, Server Action and route handler still calls requireStaff(). A kept
// session ("Keep me signed in") has its cookies renewed for another 30
// days on every request, as the server renews the session. The login page
// is given the page asked for, to return to; so is requireStaff(), in a
// header, for a session it finds has ended.
function staffRoute(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  if (OPEN_STAFF_PATHS.includes(pathname)) return NextResponse.next();
  const session = request.cookies.get(SESSION_COOKIE)?.value;
  if (session) {
    const headers = new Headers(request.headers);
    headers.set(STAFF_PATH_HEADER, pathname + search);
    const response = NextResponse.next({ request: { headers } });
    if (request.cookies.has(KEEP_COOKIE)) {
      response.cookies.set(sessionCookie(session, true));
      response.cookies.set(keepCookie());
    }
    return response;
  }
  if (pathname.startsWith("/staff/api/")) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  return NextResponse.redirect(siteOf(request).url(loginPath(pathname + search)));
}

/** The request, answered with the page at `pathname`, with its own query, its address unchanged. */
function rewrite(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.rewrite(url);
}

// Every request but for a file of the build's or an organisation's comes
// here, and is answered for the organisation whose address it was made to
// (organisationFor(), lib/site-hosts.ts):
//
// - at an organisation's other address, such as with www, by the same path
//   at its own, but for what every address serves (servedAtEveryAddress()),
//   which is answered there: an email's one-click unsubscribe and an outside
//   service's webhook are asked at the address they were given, and may
//   follow no redirect;
// - at an address it has a redirect for (lib/redirects.ts), by that, from
//   the address as it was asked for;
// - on the staff pages, by the staff check (staffRoute()), where the
//   organisation has staff pages (hasStaffPages());
// - on anything else, from its path in the app (pathInApp()): what every
//   address shares as it is, and the rest in its folder, where whatever
//   isn't its own is its 404. Its folder's path is one of those at its own
//   address, where its pages are at the top; at an address that's no
//   organisation's, its pages are under its folder, as it is.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const host = requestHost(request.headers);
  const own = organisationOfHost(host);
  if (own && host !== new URL(own.origin).host && !servedAtEveryAddress(pathname)) {
    return NextResponse.redirect(`${own.origin}${pathname}${search}`, 308);
  }
  const organisation = organisationFor(host, pathname);
  const redirect = redirectFor(redirectsOf(organisation), pathname, search);
  if (redirect) return NextResponse.redirect(siteOf(request).url(redirect.location), redirect.permanent ? 308 : 307);
  if (isStaffPath(pathname) && hasStaffPages(organisation)) return staffRoute(request);
  const inApp = pathInApp(organisation, pathname, own !== undefined);
  return inApp === pathname ? NextResponse.next() : rewrite(request, inApp);
}

// A literal, as Next reads it before the build runs anything; proxy.test.ts
// checks it. Every address but the build's own files and the fonts, the
// files in an organisation's folder (lib/site-hosts.ts, folderOf()): its
// pictures, documents, films and maps, which any address may serve, and
// Netlify's functions, which the scheduled jobs call (netlify/scheduled.ts)
// and which a rewrite into a folder would make a 404.
export const config = {
  matcher: ["/((?!_next/static/|_next/image|fonts/|shared/|\\.netlify/|[a-z0-9-]+/(?:images|pdfs|videos|data)/).*)"],
};

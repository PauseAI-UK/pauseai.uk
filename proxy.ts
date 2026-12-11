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
import {
  organisationFor,
  requestHost,
  siteFor,
  STAFF_IMAGES,
  TREATY_FILES,
  TREATY_IMAGES,
  TREATY_PATH,
  TREATY_REGISTER_PATH,
} from "@/lib/site-hosts";
import { siteUrl } from "@/lib/site-url.server";

/** An address no page can have, as a folder whose name starts with an underscore is never a route: rewritten to it, a request gets PauseAI UK's 404. */
const NO_PAGE = "/_no-page";

/** Where the treaty's own 404 is: any address under its page that's no file of its own (`[...missing]`). */
const TREATY_MISSING = `${TREATY_PATH}/missing`;

/** AI Treaty Now's own files, served at its root from beside its page. */
const TREATY_ROOT_FILES: Record<string, string> = {
  "/robots.txt": `${TREATY_PATH}/robots.txt`,
  "/sitemap.xml": `${TREATY_PATH}/sitemap.xml`,
  "/favicon.ico": `${TREATY_IMAGES}/favicon/favicon.ico`,
};

/** Where AI Treaty Now's page's browser sends its form, and reports an error and a policy broken. */
const TREATY_ROUTES = [TREATY_REGISTER_PATH, "/api/browser-error", "/api/csp-report"];

/** The request, answered with the page at `pathname`, with its own query, its address unchanged. */
function rewrite(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.rewrite(url);
}

/**
 * AI Treaty Now's addresses: its page at "/", its own robots.txt, sitemap
 * and icon, its pictures, the build's scripts, the fonts, where its form
 * is sent, and where its browser reports. Its pictures are served as they
 * are, so next/image's service isn't among them. Anything else, PauseAI
 * UK's pages and files among them, and its page under its address in the
 * app, is the treaty's 404.
 */
function treatyRoute(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  if (pathname === "/") return rewrite(request, TREATY_PATH);
  if (TREATY_ROOT_FILES[pathname]) return rewrite(request, TREATY_ROOT_FILES[pathname]);
  const own =
    (pathname.startsWith("/_next/") && pathname !== "/_next/image") ||
    pathname.startsWith(`${TREATY_FILES}/`) ||
    pathname.startsWith("/fonts/") ||
    TREATY_ROUTES.includes(pathname);
  return own ? NextResponse.next() : rewrite(request, TREATY_MISSING);
}

/** The treaty's page and its files, which aren't PauseAI UK's: under pauseai.uk, a 404 like any address it has no page for. */
function isTreatyOnly(pathname: string): boolean {
  return pathname === TREATY_PATH || pathname.startsWith(`${TREATY_PATH}/`) || pathname.startsWith(`${TREATY_FILES}/`);
}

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
  return NextResponse.redirect(siteUrl(loginPath(pathname + search), request));
}

/** Whether `pathname` is a staff page's, or a staff route's. */
const isStaffPath = (pathname: string) => pathname === "/staff" || pathname.startsWith("/staff/");

/** Whether a request is for one of the pictures every organisation's staff pages show, as it is or resized (next/image). */
function isStaffPicture(request: NextRequest): boolean {
  const { pathname, searchParams } = request.nextUrl;
  const picture = pathname === "/_next/image" ? (searchParams.get("url") ?? "") : pathname;
  return picture.startsWith(`${STAFF_IMAGES}/`);
}

// Each site gets its own pages and nothing of the other's (lib/site-hosts.ts):
// AI Treaty Now only the treaty's, and PauseAI UK none of them. Any other
// address, such as a deploy preview's, has both. The staff pages, after the
// staff check, and their pictures are at the address of each organisation
// that has any (hasStaffPages()).
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const host = requestHost(request.headers);
  const own = organisationOfHost(host);
  // An organisation's other address, such as with www, goes to the same
  // path at its own, before anything here rewrites the path. On Netlify
  // this runs ahead of next.config.ts's redirects and netlify.toml's, which
  // see the rewritten path.
  if (own && host !== new URL(own.origin).host) {
    return NextResponse.redirect(`${own.origin}${pathname}${search}`, 308);
  }
  const site = siteFor(request.headers);
  if (hasStaffPages(organisationFor(host, pathname))) {
    if (isStaffPath(pathname)) return staffRoute(request);
    if (isStaffPicture(request)) return NextResponse.next();
  }
  if (site === "treaty") return treatyRoute(request);
  if (site === "pauseai-uk" && isTreatyOnly(pathname)) return rewrite(request, NO_PAGE);
  return NextResponse.next();
}

// Literals, as Next reads them before the build runs anything; proxy.test.ts
// checks them against lib/site-hosts.ts. Every address of AI Treaty Now's, to
// keep it to its own, and every request that says which organisation's
// address a fixture build should answer it as (FIXTURE_HOST_HEADER); under
// any other, only /staff and the treaty's page and files, so a PauseAI UK
// page or picture never waits on this.
export const config = {
  matcher: [
    "/staff/:path*",
    "/march-for-an-ai-treaty/:path*",
    "/ai-treaty-now/:path*",
    { source: "/:path*", has: [{ type: "host", value: "(www\\.)?aitreaty\\.now" }] },
    { source: "/:path*", has: [{ type: "header", key: "x-fixture-host" }] },
  ],
};

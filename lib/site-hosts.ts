import { FIXTURE_HOST_HEADER } from "./server/fixtures/fixture-env.mjs";
import {
  DEFAULT_ORGANISATION,
  FIXTURE_BUILD,
  FIXTURE_ORIGINS,
  hasStaffPages,
  hostsOf,
  organisationOfHost,
  ORGANISATIONS,
  PAUSEAI_UK_ORGANISATION,
  servesApi,
  ALLIANCE_ORGANISATION,
  type Organisation,
} from "./organisations";

// The sites this app serves, each on its organisation's addresses
// (lib/organisations.ts). Each organisation's pages are in a folder of the
// app named by its slug, app/(sites)/<slug>/, and its files in one of
// public/ named the same, so both are under the one path, folderOf(). The
// proxy (proxy.ts) puts a request to an organisation's address into its
// folder, and next.config.ts gives each address its own headers.

/** March to Freeze AI's addresses. */
export const ALLIANCE_HOSTS = hostsOf(ALLIANCE_ORGANISATION);

/** Where a build on fixture data serves March to Freeze AI (FIXTURE_ORIGINS), if this is one that was told. */
const ALLIANCE_FIXTURE_ORIGIN: string | undefined = FIXTURE_ORIGINS[ALLIANCE_HOSTS[0]];

/**
 * The same, as a pattern for next.config.ts's `has` and `missing`
 * conditions, which match a request's host, without its port, against it;
 * with the host a build on fixture data serves it at, where it's one.
 */
export const ALLIANCE_HOST_PATTERN = `(${[
  ...ALLIANCE_HOSTS,
  ...(ALLIANCE_FIXTURE_ORIGIN ? [new URL(ALLIANCE_FIXTURE_ORIGIN).hostname] : []),
]
  .map((host) => host.replaceAll(".", "\\."))
  .join("|")})`;

/** March to Freeze AI's own address, for its links and where its browsers report. */
export const ALLIANCE_ORIGIN = ALLIANCE_ORGANISATION.origin;

/** The same without https://, as a request to it, its emails' addresses and its words name it. */
export const ALLIANCE_HOST = ALLIANCE_HOSTS[0];

/**
 * Where an organisation's pages are in the app, and its files: the path of
 * its folder, named by its slug. Its pages are app/(sites)/<slug>/, its
 * pictures public/<slug>/images/ and, where it has any, its documents in
 * pdfs/, its films in videos/ and its maps in data/.
 */
export const folderOf = (organisation: Organisation) => `/${organisation.slug}`;

/** PauseAI UK's folder. */
export const PAUSEAI_UK_FILES = folderOf(PAUSEAI_UK_ORGANISATION);

/** March to Freeze AI's folder. */
export const ALLIANCE_FILES = folderOf(ALLIANCE_ORGANISATION);

/** The folder of every picture and icon March to Freeze AI's page loads. */
export const ALLIANCE_IMAGES = `${ALLIANCE_FILES}/images`;

/** The folder of the pictures the staff pages show whatever the organisation, such as a job's icon. */
export const STAFF_IMAGES = "/shared/images";

const FORWARDED_HOST_HEADER = "x-forwarded-host";

/** The headers requestHost() goes by, for what keeps a request's to ask it later. */
export const ADDRESS_HEADERS = ["host", FIXTURE_HOST_HEADER, FORWARDED_HOST_HEADER] as const;

/**
 * The address a request was made to, without its port: its Host, which the
 * CDN routes and caches by. Never a header such as X-Forwarded-Host, which
 * anyone can send: a pauseai.uk address answered as the march's could be
 * cached as that address's page.
 *
 * A build on fixture data (`fixtures`) has no real organisation's address,
 * and serves each organisation at one of its own (`served`,
 * FIXTURE_ORIGINS): a request to one, by its Host with its port, is to that
 * organisation's address, which this gives. There the address asked is
 * X-Forwarded-Host's where a request has it, as Next's own server sets it
 * to the Host a browser asked and passes it on when it asks itself, at
 * localhost, for the page a Server Action redirects to. Behind `npm run
 * serve`'s proxy, where the Host is always localhost's, FIXTURE_HOST_HEADER
 * says instead.
 */
export function requestHost(headers: Headers, fixtures = FIXTURE_BUILD, served = FIXTURE_ORIGINS): string {
  const said = fixtures && (headers.get(FIXTURE_HOST_HEADER) || headers.get(FORWARDED_HOST_HEADER));
  const asked = (said || (headers.get("host") ?? "")).toLowerCase();
  const own = fixtures ? Object.keys(served).find((host) => new URL(served[host]).host === asked) : undefined;
  return own ?? asked.replace(/:\d+$/, "");
}

/** The organisation whose folder `path` is in, or none. */
export function organisationOfPath(path: string): Organisation | undefined {
  return ORGANISATIONS.find((organisation) => {
    const folder = folderOf(organisation);
    return path === folder || path.startsWith(`${folder}/`);
  });
}

/**
 * The organisation a request to `host` for `path` is for: its address's.
 * Any other address, such as a deploy preview's or a local server's, serves
 * every organisation's pages: each under its folder, and the one any
 * address works as at the top too. So there it's the one whose folder the
 * path is in, else that one.
 */
export function organisationFor(host: string, path = "/"): Organisation {
  return organisationOfHost(host) ?? organisationOfPath(path) ?? DEFAULT_ORGANISATION;
}

/**
 * Where the page at `appPath` in the app is at an address that's no
 * organisation's, such as a deploy preview's or a local server's: the one
 * any address works as has its pages at the top, and every other its own
 * under its folder (proxy.ts).
 */
export function pathOnAnyAddress(appPath: string): string {
  const folder = folderOf(DEFAULT_ORGANISATION);
  if (appPath === folder) return "/";
  return appPath.startsWith(`${folder}/`) ? appPath.slice(folder.length) : appPath;
}

/**
 * The API's routes that are no one site's, which every organisation's
 * address serves: where a browser reports an error, and a policy broken,
 * from any organisation's pages; Luma's webhook, which knows whose call it
 * is by the secret that signed it, and Postmark's bounces, by the password
 * it carries; the one-click unsubscribe in an email's headers, which is
 * the organisation's whose address its email linked to; and the health
 * checks, each of which checks the organisation whose address it's asked
 * at. The rest of the
 * API is behind PauseAI UK's pages, and only its address serves it
 * (servesApi()).
 */
const EVERY_ADDRESS = [
  "/api/browser-error",
  "/api/csp-report",
  "/api/luma/webhook",
  "/api/postmark/bounce",
  "/api/unsubscribe",
  "/api/health",
];

/** Whether `pathname` is one of the API's routes that every address serves, or under one: /api/health/product/sign-ups. */
export function servedAtEveryAddress(pathname: string): boolean {
  return EVERY_ADDRESS.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

/** Each organisation's own files at the top of its address, from its folder. */
const ROOT_FILES: Record<string, string> = { "/favicon.ico": "/images/favicon/favicon.ico" };

/** Whether `pathname` is a staff page's, or a staff route's. */
export const isStaffPath = (pathname: string) => pathname === "/staff" || pathname.startsWith("/staff/");

/**
 * Whether a request for `pathname`, answered as `organisation`, is served
 * as it is: what every address shares (the build's scripts and resized
 * pictures, the fonts, and the pictures any organisation's staff pages
 * show), its staff pages where it has any, the API where it serves it
 * (servesApi()), and the API's routes that are no one site's at any
 * (EVERY_ADDRESS); and its folder, but at its own address (`own`), where
 * its pages are at the top, so each has the one address. Its files there,
 * its pictures and the like, never reach the proxy (proxy.ts, `config`).
 */
function servesAsIs(organisation: Organisation, pathname: string, own: boolean): boolean {
  if (["/_next/", "/fonts/", "/shared/"].some((start) => pathname.startsWith(start))) return true;
  if (isStaffPath(pathname)) return hasStaffPages(organisation);
  if (pathname.startsWith("/api/")) return servesApi(organisation) || servedAtEveryAddress(pathname);
  return !own && organisationOfPath(pathname) === organisation;
}

/**
 * The path in the app that answers a request for `pathname` as
 * `organisation`'s (proxy.ts), at its own address (`own`) or one that's no
 * organisation's: the same, where that serves it as it is (servesAsIs()),
 * else that path in the organisation's folder, where whatever isn't its
 * own is its 404. "/" is its folder's page, and its icon is in its
 * pictures.
 */
export function pathInApp(organisation: Organisation, pathname: string, own: boolean): string {
  if (servesAsIs(organisation, pathname, own)) return pathname;
  const folder = folderOf(organisation);
  const file = ROOT_FILES[pathname];
  return file ? `${folder}${file}` : `${folder}${pathname === "/" ? "" : pathname}`;
}

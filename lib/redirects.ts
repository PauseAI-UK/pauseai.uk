// Each organisation's redirects, which the proxy (proxy.ts) answers from the
// address a visitor asked for, before it puts the request into the
// organisation's folder. A redirect in next.config.ts would see the address
// the proxy had made on some hosts, Netlify's among them, and the visitor's
// on others, so none is there.
import { staffHref } from "@/lib/staff-links";
import { FIRST_CAMPAIGN_SLUG } from "@/lib/content/pauseai-uk/campaigns";
import { MARCH_PATH, MARCH_SHORT_PATH } from "@/lib/content/pauseai-uk/redirect-addresses";
import type { Organisation } from "@/lib/organisations";
import { PAUSEAI_UK_FILES, STAFF_IMAGES } from "@/lib/site-hosts";

/**
 * A redirect, written as next.config.ts's are: `source` is a path whose
 * segments may be `:name` (one segment), `:name*` (none or more) or
 * `:name+` (one or more), and `destination` names them where they go. A
 * colon meant as itself is `\\:`.
 */
export type Redirect = { source: string; destination: string; permanent: boolean };

// Files were in public/ by kind before each organisation had one folder
// there: the staff pages' pictures at /images/staff/…. They keep working, at the same file where it is now, at
// every organisation's address. So do the staff pages' folders with no page
// of their own, which every organisation's staff pages have.
const EVERY_SITE: Redirect[] = [
  { source: "/images/staff/:path*", destination: `${STAFF_IMAGES}/:path*`, permanent: true },
  { source: `${staffHref.campaigns}/letters`, destination: staffHref.campaigns, permanent: true },
  {
    source: `${staffHref.correspondence}/one-off`,
    destination: `${staffHref.correspondence}?type=one-off`,
    permanent: true,
  },
];

const PAUSEAI_UK: Redirect[] = [
  // The stories section moved to /people; shared story permalinks
  // (CopyLinkButton) predate the rename and must keep resolving.
  { source: "/stories", destination: "/people", permanent: true },
  { source: "/stories/:slug", destination: "/people/:slug", permanent: true },
  // Email your MP's campaign pages were built at /campaigns-v2 before
  // replacing /campaigns, and links to them were shared while testing.
  { source: "/campaigns-v2", destination: `/campaigns/${FIRST_CAMPAIGN_SLUG}`, permanent: true },
  { source: "/campaigns-v2/:path*", destination: "/campaigns/:path*", permanent: true },
  // PauseCon UK 2027 was announced as PauseCon London 2027, at
  // /pausecon-london-2027: links to its page and sign-up form were shared,
  // nights links emailed, and its form posts to its endpoint from a page
  // loaded before the rename. A 308 keeps the post.
  { source: "/pausecon-london-2027/:path*", destination: "/pausecon-uk-2027/:path*", permanent: true },
  { source: "/api/pausecon-london-2027/:path*", destination: "/api/pausecon-uk-2027/:path*", permanent: true },
  // The Glasgow local group became the Scotland local group.
  { source: "/glasgow", destination: "/scotland", permanent: true },
  // There's no list of demonstrations yet, so /demonstrations goes to the track record,
  // which tells of them. Temporary, so browsers don't remember it once there's a list.
  { source: "/demonstrations", destination: "/track-record", permanent: false },
  // Demonstrations were under /protests, and links to them were shared: each
  // keeps working, at the same page under /demonstrations.
  { source: "/protests", destination: "/track-record", permanent: false },
  { source: "/protests/:path+", destination: "/demonstrations/:path+", permanent: true },
  // London's 2027 march was the March Against AI Extinction on 10 April
  // 2027, at this address, which was shared and printed.
  {
    source: "/demonstrations/march-against-ai-extinction-apr-27",
    destination: "/demonstrations/march-to-freeze-ai-mar-27",
    permanent: true,
  },
  // /campaigns goes to the first campaign in priority order, which can
  // change, so temporary. Here rather than a page's redirect(): a page
  // that redirects while rendering leaves the site's header and footer
  // with nothing between them for a moment on a client-side navigation.
  { source: "/campaigns", destination: `/campaigns/${FIRST_CAMPAIGN_SLUG}`, permanent: false },
  // The march's short link, keeping its utm_source. Temporary, so it can
  // point to the next march.
  { source: MARCH_SHORT_PATH, destination: MARCH_PATH, permanent: false },
  // The march's name as a link, without the date, the same way.
  { source: "/march-against-ai-extinction", destination: MARCH_PATH, permanent: false },
  // Old backlink used a space instead of a hyphen in the filename, as the
  // address asked for has it, percent-encoded.
  {
    source: "/pdfs/Donor%20Prospectus.pdf",
    destination: `${PAUSEAI_UK_FILES}/pdfs/Donor-Prospectus.pdf`,
    permanent: true,
  },
  // PauseAI UK's pictures, documents, films and maps were at /images/…,
  // /pdfs/…, /videos/… and /data/…, and its icons at /favicon/…. Those
  // addresses are in emails and letters it sent, in the database, in its
  // feeds and in other sites' pages: each keeps working, at the same file
  // in its folder.
  ...["images", "pdfs", "videos", "data"].map((kind) => ({
    source: `/${kind}/:path*`,
    destination: `${PAUSEAI_UK_FILES}/${kind}/:path*`,
    permanent: true,
  })),
  { source: "/favicon/:path*", destination: `${PAUSEAI_UK_FILES}/images/favicon/:path*`, permanent: true },
  // Malformed crawled URL: destination concatenated onto itself with no separator.
  {
    source: "/global-ai-sentiment-2026https\\:/pauseai.uk/global-ai-sentiment-2026",
    destination: "/global-ai-sentiment-2026",
    permanent: true,
  },
];

/** Each organisation's own redirects, by its slug. */
const OWN: Record<string, Redirect[]> = { "pauseai-uk": PAUSEAI_UK };

/** An organisation's redirects, after those of every organisation's address: the first that matches an address is the one it takes. */
export function redirectsOf(organisation: Organisation): Redirect[] {
  return [...EVERY_SITE, ...(OWN[organisation.slug] ?? [])];
}

/** A path's segment of a source or destination: its parameter's name and kind, or itself. */
const PARAMETER = /^:(\w+)([*+]?)$/;

/** The literal part of a source, as a regular expression's: `\:` is a colon. */
const literal = (text: string) => text.replace(/\\:/g, ":").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A source as a regular expression of the whole path, each parameter a named group. */
function sourcePattern(source: string): RegExp {
  const parts = source.split(/(?<!\\)(?=\/)/).map((segment) => {
    const parameter = PARAMETER.exec(segment.slice(1));
    if (!parameter) return literal(segment);
    const [, name, kind] = parameter;
    if (kind === "*") return `(?:/(?<${name}>.*))?`;
    return kind === "+" ? `/(?<${name}>.+)` : `/(?<${name}>[^/]+)`;
  });
  return new RegExp(`^${parts.join("")}$`);
}

/** A destination with each parameter given its value: one of `:name*` with none leaves its segment out. */
function filledIn(destination: string, values: Record<string, string | undefined>): string {
  return destination.replace(/\/:(\w+)[*+]?/g, (_, name: string) => (values[name] ? `/${values[name]}` : ""));
}

/**
 * Where a request for `path` (as asked for, percent-encoded) with `search`
 * goes, by the first of `redirects` whose source it matches, and whether
 * for good: the destination with the request's query added to its own, or
 * none. Slashes repeated in the path count as one, as a crawler may join
 * an address onto another.
 */
export function redirectFor(
  redirects: Redirect[],
  path: string,
  search = "",
): { location: string; permanent: boolean } | undefined {
  const asked = path.replace(/\/{2,}/g, "/");
  for (const redirect of redirects) {
    const match = sourcePattern(redirect.source).exec(asked);
    if (!match) continue;
    const [pathname, query = ""] = filledIn(redirect.destination, match.groups ?? {}).split("?");
    const params = new URLSearchParams(query);
    for (const [key, value] of new URLSearchParams(search)) if (!params.has(key)) params.append(key, value);
    const joined = params.toString();
    return { location: joined ? `${pathname}?${joined}` : pathname, permanent: redirect.permanent };
  }
  return undefined;
}

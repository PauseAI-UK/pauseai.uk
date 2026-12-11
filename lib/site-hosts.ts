import { FIXTURE_HOST_HEADER } from "./server/fixtures/fixture-env.mjs";
import {
  DEFAULT_ORGANISATION,
  FIXTURE_BUILD,
  hostsOf,
  ORGANISATIONS,
  organisationOfHost,
  PAUSEAI_UK_ORGANISATION,
  TREATY_ORGANISATION,
  type Organisation,
} from "./organisations";

// The two sites this app serves, each on its organisation's addresses
// (lib/organisations.ts): PauseAI UK, and AI Treaty Now, the March for an AI
// Treaty's site. proxy.ts sends each request to its site's pages and nothing
// else, and next.config.ts gives each its own headers and redirects.

/** Which site a request is for. "both" is any other address, such as a deploy preview or a local server, which serves every page of each, the treaty's at TREATY_PATH. */
export type SiteFor = "treaty" | "pauseai-uk" | "both";

/** AI Treaty Now's addresses. */
export const TREATY_HOSTS = hostsOf(TREATY_ORGANISATION);

/** The same, as a pattern for next.config.ts's `has` and `missing` conditions, which match a request's host against it. */
export const TREATY_HOST_PATTERN = "(www\\.)?aitreaty\\.now";

/** AI Treaty Now's own address, for its links and where its browsers report. */
export const TREATY_ORIGIN = TREATY_ORGANISATION.origin;

/** PauseAI UK's addresses. */
const PAUSEAI_UK_HOSTS = hostsOf(PAUSEAI_UK_ORGANISATION);

/** Where the treaty's page is in the app, which AI Treaty Now serves at its "/". */
export const TREATY_PATH = "/march-for-an-ai-treaty";

/**
 * The folders of an organisation's own files in public/, each named by its
 * slug: its pictures in images/, and where it has any, its documents in
 * pdfs/, its films in videos/ and its maps in data/.
 */
export const ORGANISATION_FOLDERS = ORGANISATIONS.map((organisation) => organisation.slug);

/** PauseAI UK's folder of them. */
export const PAUSEAI_UK_FOLDER = PAUSEAI_UK_ORGANISATION.slug;

/** The folder of every picture and icon AI Treaty Now's page loads, which no PauseAI UK page uses. */
export const TREATY_IMAGES = `/images/${TREATY_ORGANISATION.slug}`;

/** The folder in images/ that's no organisation's: the staff pages' pictures. */
const STAFF_FOLDER = "staff";

/** The folder of the pictures the staff pages show whatever the organisation, such as a job's icon. */
export const STAFF_IMAGES = `/images/${STAFF_FOLDER}`;

/** Every folder in images/: each organisation's, and the staff pages'. No picture is outside them. */
export const IMAGE_FOLDERS = [...ORGANISATION_FOLDERS, STAFF_FOLDER];

/**
 * The address a request was made to, without its port: its Host, which the
 * CDN routes and caches by. Never a header such as X-Forwarded-Host, which
 * anyone can send: a pauseai.uk address answered as the treaty's could be
 * cached as that address's page. Only a build on fixture data (`fixtures`),
 * which has one address of its own and no real organisation's, goes by
 * FIXTURE_HOST_HEADER where a request has it, so the storyboard and a
 * served branch can ask as any organisation's address.
 */
export function requestHost(headers: Headers, fixtures = FIXTURE_BUILD): string {
  const host = (fixtures && headers.get(FIXTURE_HOST_HEADER)) || (headers.get("host") ?? "");
  return host.replace(/:\d+$/, "").toLowerCase();
}

/** Which site a request is for, by the address it was made to. */
export function siteFor(headers: Headers): SiteFor {
  const host = requestHost(headers);
  if (TREATY_HOSTS.includes(host)) return "treaty";
  if (PAUSEAI_UK_HOSTS.includes(host)) return "pauseai-uk";
  return "both";
}

/**
 * The organisation a request to `host` for `path` is for: its address's.
 * Any other address, such as a deploy preview's or a local server's, serves
 * both sites, so it's AI Treaty Now's at the treaty's page and PauseAI UK's
 * elsewhere.
 */
export function organisationFor(host: string, path = "/"): Organisation {
  const own = organisationOfHost(host);
  if (own) return own;
  if (path === TREATY_PATH || path.startsWith(`${TREATY_PATH}/`)) return TREATY_ORGANISATION;
  return DEFAULT_ORGANISATION;
}

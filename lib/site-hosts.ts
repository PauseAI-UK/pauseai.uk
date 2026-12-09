// The two sites this app serves, each on its own addresses: PauseAI UK, and
// AI Treaty Now, the March for an AI Treaty's site. proxy.ts sends each
// request to its site's pages and nothing else, and next.config.ts gives each
// its own headers and redirects.

/** Which site a request is for. "both" is any other address, such as a deploy preview or a local server, which serves every page of each, the treaty's at TREATY_PATH. */
export type SiteFor = "treaty" | "pauseai-uk" | "both";

/** AI Treaty Now's addresses. */
export const TREATY_HOSTS = ["aitreaty.now", "www.aitreaty.now"];

/** The same, as a pattern for next.config.ts's `has` and `missing` conditions, which match a request's host against it. */
export const TREATY_HOST_PATTERN = "(www\\.)?aitreaty\\.now";

/** AI Treaty Now's own address, for its links and where its browsers report. */
export const TREATY_ORIGIN = "https://aitreaty.now";

/** PauseAI UK's addresses. */
export const PAUSEAI_UK_HOSTS = ["pauseai.uk", "www.pauseai.uk"];

/** Where the treaty's page is in the app, which AI Treaty Now serves at its "/". */
export const TREATY_PATH = "/march-for-an-ai-treaty";

/** The folder of every picture and icon AI Treaty Now's page loads, which no PauseAI UK page uses. */
export const TREATY_IMAGES = "/images/ai-treaty-now";

/**
 * The address a request was made to, without its port: its Host, which the
 * CDN routes and caches by. Never a header such as X-Forwarded-Host, which
 * anyone can send: a pauseai.uk address answered as the treaty's could be
 * cached as that address's page.
 */
export function requestHost(headers: Headers): string {
  return (headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
}

/** Which site a request is for, by the address it was made to. */
export function siteFor(headers: Headers): SiteFor {
  const host = requestHost(headers);
  if (TREATY_HOSTS.includes(host)) return "treaty";
  if (PAUSEAI_UK_HOSTS.includes(host)) return "pauseai-uk";
  return "both";
}

// The march's addresses, which PauseAI UK's redirects lead to
// (lib/redirects.ts) and the march's content takes from here too. A file of
// their own, as the proxy, which answers the redirects, runs for every page: importing the content itself would make a
// change to any of its words a change to every page.

/** The next march's page, the sign-up (march, ./march.ts). */
export const MARCH_PATH = "/demonstrations/march-against-ai-extinction-apr-27";

/** The next march's short link, which redirects to MARCH_PATH. */
export const MARCH_SHORT_PATH = "/march";

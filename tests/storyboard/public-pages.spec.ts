import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { BLOG, posts } from "../../lib/content/pauseai-uk/blog";
import { BRIEFINGS, briefings } from "../../lib/content/pauseai-uk/briefings";
import { CODE_CAMPAIGNS, campaignPath } from "../../lib/content/pauseai-uk/campaigns";
import { feedPath } from "../../lib/content/pauseai-uk/posts";
import { freezeMarch } from "../../lib/content/safeai-us/march";
import { ALLIANCE_ORGANISATION } from "../../lib/organisations";
import { DYNAMIC_EXAMPLES, isStaffRoute, ROUTES } from "../routes";
import { fakeTurnstile } from "./turnstile-steps";
import { addressOf, BASE, expect, expectConsole, frame, story, test } from "./fixtures";
import { hydrated } from "./settle";
import type { Section } from "./report/frames";

export const section: Section = { name: "Every public page", part: "Public site", order: 10 };

// Every public page on the site (tests/routes.ts), loaded in a real browser
// against the production build, and pictured. This is the gate for page.tsx
// and layout.tsx, which sit outside the Vitest coverage report
// (docs/storyboard.md). The staff pages are in their own sections, staff-login.spec.ts first.
//
// Hydration mismatches are silent by design here: app/layout.tsx sets
// suppressHydrationWarning on both <html> and <body>, which hides the warning
// that would otherwise announce one. Meanwhile app/(sites)/pauseai-uk/(site)/page.tsx shuffles the hero
// photos on the server on every render, and components/events/EventList.tsx computes
// "Happening today" after mount specifically to avoid a day-boundary mismatch.
// So the conditions for one exist and the usual alarm is muted. Each page
// fails, as every flow does, on console errors and on React's hydration
// messages, which arrive as warnings (watchConsole in fixtures.ts).

// A campaign's write and preview pages show nothing without a postcode and a
// letter: the campaigns flow "the write, preview and sent pages, opened
// without a lookup or a letter" pictures that once, and the ZZ99ZZ flow
// pictures them filled in.
const EMPTY_STEP = /^\/campaigns\/[^/]+\/(write|preview)$/;
// The component gallery has its own section, gallery.spec.ts, which pictures
// its index and every group's page.
const GALLERY = /^\/gallery(\/|$)/;
// Someone's contact preferences open only from a link made for them: email-settings.spec.ts pictures them, and
// alliance-emails.spec.ts March to Freeze AI's.
const SETTINGS_LINK = /^(\/safeai-us)?\/contact-preferences\/./;
// A campaign staff made has pages once they've made it, which this section's database never has:
// staff-campaigns.spec.ts's "Staff make a campaign" pictures them.
const MADE_CAMPAIGN = new Set(
  Object.entries(DYNAMIC_EXAMPLES)
    .filter(([pattern]) => pattern.startsWith("/campaigns/[slug]"))
    .map(([, route]) => route),
);
// March to Freeze AI's 404 answers 404: "March to Freeze AI's missing page", below, pictures it.
const ALLIANCE_MISSING = DYNAMIC_EXAMPLES["/safeai-us/[...missing]"];
// Each of the code's campaigns has its sent page at [slug], whose one example is a campaign staff made, so
// they're added here, each under its own address.
const CODE_SENT = CODE_CAMPAIGNS.map((slug) => `${campaignPath({ slug })}/sent`);
const PUBLIC_ROUTES = [
  ...ROUTES.filter(
    (route) =>
      !isStaffRoute(route) &&
      !EMPTY_STEP.test(route) &&
      !GALLERY.test(route) &&
      !SETTINGS_LINK.test(route) &&
      !MADE_CAMPAIGN.has(route) &&
      route !== ALLIANCE_MISSING,
  ),
  ...CODE_SENT,
];

// Text a page shows only when it really renders lib/server/fixtures/ rather than
// the live APIs, so the other flows are checking a known state.
const FIXTURE_TEXT: Record<string, string> = {
  "/donate": "Ada Pemberton",
  "/events": "PauseAI London: Protest at Parliament",
  "/manchester": "PauseAI Manchester Social",
};

for (const route of PUBLIC_ROUTES) {
  test(route, { tag: route === "/" ? "@phone" : [] }, async ({ page }) => {
    // A page with a form behind Turnstile, as /contact-preferences is, gets the stand-in, as no flow can pass the real one.
    await fakeTurnstile(page);
    const response = await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
    expect(response?.status(), "status").toBe(200);

    // Hydration warnings arrive just after mount, not at load: hydrated()
    // waits for the mount, then for the console to go quiet.
    await hydrated(page);

    await expect(page.locator("h1"), "exactly one <h1>").toHaveCount(1);
    if (FIXTURE_TEXT[route]) await expect(page.getByText(FIXTURE_TEXT[route])).toBeVisible();
    // The trackers count the fixture guest list, so they never show their "no access" fallback.
    if (route.startsWith("/trackers/")) await expect(page.getByText(/check the Luma access settings/i)).toHaveCount(0);

    await frame(page, route);
  });
}

test("March to Freeze AI's missing page", async ({ page }) => {
  story(
    "An address March to Freeze AI hasn't got shows its own page saying so, under its header, with a way back to the march.",
  );
  // The browser logs the page's own 404 status as a failed load.
  expectConsole(/404 \(Not Found\)/);
  const response = await page.goto(`${BASE}${ALLIANCE_MISSING}`, { waitUntil: "domcontentloaded" });
  expect(response?.status(), "status").toBe(404);
  await hydrated(page);
  await expect(page.locator("h1"), "exactly one <h1>").toHaveCount(1);
  await expect(page.getByRole("link", { name: /Go to the march/ })).toHaveAttribute("href", "/");
  await frame(page, "March to Freeze AI's page for an address it hasn't got");
});

test("March to Freeze AI at its own address", async ({ page }) => {
  story(
    `At ${ALLIANCE_HOST}, the home page is the March to Freeze AI's, with no cookie banner. Nothing of PauseAI UK's is there: its Donate page is an address March to Freeze AI hasn't got.`,
  );
  // Its form is behind Turnstile, which gets the stand-in, as no flow can pass the real one.
  await fakeTurnstile(page);
  const home = await page.goto(`${addressOf(ALLIANCE_ORGANISATION)}/`, { waitUntil: "domcontentloaded" });
  expect(home?.status(), "status").toBe(200);
  await hydrated(page);
  await expect(page).toHaveTitle(new RegExp(freezeMarch.name));
  await expect(page.locator("h1"), "exactly one <h1>").toHaveCount(1);
  await expect(page.getByRole("dialog", { name: "Cookie consent" })).toHaveCount(0);
  await frame(page, "Its home page");
  // The browser logs the page's own 404 status as a failed load.
  expectConsole(/404 \(Not Found\)/);
  const donate = await page.goto(`${addressOf(ALLIANCE_ORGANISATION)}/donate`, { waitUntil: "domcontentloaded" });
  expect(donate?.status(), "status").toBe(404);
  await hydrated(page);
  await expect(page.getByRole("link", { name: /Go to the march/ })).toHaveAttribute("href", "/");
  await frame(page, "PauseAI UK's Donate page, at its address");
});

// An <a> tag's href in a page's HTML, as the server sends it.
const LINK = /<a\b[^>]*?\shref="([^"]*)"/g;

// One flow checks every public page's links, so each page's own flow opens
// only its page, the same pages on every run (scripts/storyboard-reach.mjs
// chooses a review's flows by them).
test("Every public page's links work", async ({ request }) => {
  story("Each public page's links to the site's own pages open, from the HTML the server sends.");
  const pages = await Promise.all(
    PUBLIC_ROUTES.map(async (route) => {
      const response = await request.get(`${BASE}${route}`);
      expect(response.status(), route).toBe(200);
      return { route, html: await response.text() };
    }),
  );
  const linkedFrom = new Map<string, string>();
  for (const { route, html } of pages)
    for (const [, href] of html.matchAll(LINK)) {
      const url = new URL(href.replaceAll("&amp;", "&"), `${BASE}${route}`).href.split("#")[0];
      if (url.startsWith(BASE) && !linkedFrom.has(url)) linkedFrom.set(url, route);
    }
  const broken = await Promise.all(
    [...linkedFrom].map(async ([url, route]) => {
      const status = (await request.get(url, { maxRedirects: 5 })).status();
      return status >= 400 ? `${url} → ${status}, linked from ${route}` : [];
    }),
  );
  expect(broken.flat(), "broken same-site links").toEqual([]);
});

// Each section's Atom feed, linked from its index and its posts' pages.
for (const { opening, section, post } of [
  { opening: "The blog links to its feed", section: BLOG, post: posts[0] },
  { opening: "The briefings link to their feed", section: BRIEFINGS, post: briefings[0] },
]) {
  test(`${feedPath(section)}: the Atom feed, linked from the section's pages`, async ({ page, request }) => {
    story(`${opening}, for feed readers, from the index and each post. The feed lists the posts.`);
    const link = page.locator('head link[rel="alternate"][type="application/atom+xml"]');
    for (const path of [section.path, `${section.path}/${post.slug}`]) {
      await page.goto(`${BASE}${path}`);
      await expect(link).toHaveAttribute("href", new RegExp(`${feedPath(section)}$`));
    }
    const feed = await request.get(`${BASE}${feedPath(section)}`);
    expect(feed.headers()["content-type"]).toBe("application/xml; charset=utf-8");
    const xml = await feed.text();
    expect(xml).toContain('<feed xmlns="http://www.w3.org/2005/Atom">');
    expect(xml).toContain(`/${post.slug}"/>`);
  });
}

test("Donating on a phone", { tag: "@phone-only" }, async ({ page }) => {
  story(
    "On a phone, the donate page cuts why to give to three lines and shows its links as one line, so the Donate button is on the first screen.",
  );
  await page.goto(`${BASE}/donate`);
  await hydrated(page);
  const donate = page.getByRole("button", { name: /^Donate £\d+ a month$/ });
  const { y, height } = (await donate.boundingBox())!;
  expect(y + height, "the Donate button's foot, within the first screen").toBeLessThan(page.viewportSize()!.height);
  await frame(page, "The donate page");
  story("Read more opens the rest of why to give.");
  const readMore = page.getByRole("button", { name: /Read more/ });
  await readMore.click();
  await expect(readMore).toBeHidden();
  await expect(page.getByText(/from mid-2026 we need to fund ourselves/)).toBeVisible();
  await frame(page, "Why to give, opened");
});

test("The Groups menu", { tag: "@desktop-only" }, async ({ page }) => {
  story(
    "The Groups menu in the header lists the local groups in one column, and beside them the communities, such as parents and teachers.",
  );
  await page.goto(`${BASE}/london`);
  const trigger = page.getByRole("link", { name: "Groups", exact: true });
  const menu = trigger.locator("..");
  // Opened by focus, not hover: a frame moves the pointer away first, which
  // would close a hovered menu.
  await trigger.focus();
  const parents = menu.getByRole("menuitem", { name: "Parents" });
  await expect(menu.getByRole("menuitem", { name: "Cambridge" })).toBeVisible();
  await expect(parents).toBeVisible();
  await frame(page, "The Groups menu");
  story("Choosing Parents opens the parents' page, and the menu closes.");
  await parents.click();
  await expect(page).toHaveURL(`${BASE}/parents`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("PauseAI Parents");
  await expect(parents).toBeHidden();
  await frame(page, "The parents' page");
});

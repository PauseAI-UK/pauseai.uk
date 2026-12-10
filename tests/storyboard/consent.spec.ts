import type { BrowserContext, Page } from "@playwright/test";
import { ANALYTICS_URL, BASE, CONSENT_KEY, expect, flowStorageState, frame, story, test } from "./fixtures";
import type { Section } from "./report/frames";

export const section: Section = { name: "Cookie consent", part: "Public site", order: 60 };

// Cookie consent across pages. The banner itself, and what each button does on
// the page, are tested in components/layout/layout.browser.test.tsx. This file
// covers what a component test can't: a first visit on a real build, and that
// the choice is remembered from one page to the next.

const GA_DISABLED = "ga-disable-G-DLLRWZCYD7";

// Every other flow starts with cookies accepted; these start on a first visit,
// with no choice made, unless a flow sets one.
test.use({ storageState: async ({ flowDatabase }, provide) => provide(flowStorageState(flowDatabase, null)) });

// The fixtures block analytics for every flow; this records whether the page
// tried to load it, which is what consent is about.
async function analyticsRequests(page: Page) {
  const requested: string[] = [];
  await page.route(ANALYTICS_URL, (route) => {
    requested.push(route.request().url());
    return route.abort();
  });
  return requested;
}

/** Google Analytics' and Google Ads' cookies in the browser. */
async function googleCookies(context: BrowserContext) {
  return (await context.cookies())
    .map((c) => c.name)
    .filter((n) => n.startsWith("_ga") || n === "_gid" || n.startsWith("_gcl_"));
}

const banner = (page: Page) => page.getByRole("dialog", { name: "Cookie consent" });

async function choose(page: Page, choice: "Accept" | "Decline") {
  await banner(page).getByRole("button", { name: choice }).click();
  await expect(banner(page)).toHaveCount(0);
}

test("A first visit", { tag: "@phone" }, async ({ page, context }) => {
  story(
    "Someone opens the site for the first time. The cookie banner asks before anything of Google's loads, and nothing does until they answer.",
  );
  const requested = await analyticsRequests(page);
  await page.goto(`${BASE}/privacy`, { waitUntil: "load" });
  await expect(banner(page)).toBeVisible();
  await frame(page, "The cookie banner, on a first visit");
  expect(requested).toEqual([]);
  expect(await googleCookies(context)).toEqual([]);

  story("They accept. Google Tag Manager and Analytics load, and the banner doesn't come back on the next page.");
  await choose(page, "Accept");
  await expect.poll(() => requested.length).toBeGreaterThan(0);
  await frame(page, "The privacy page, after accepting");

  requested.length = 0;
  await page.goto(`${BASE}/what-is-pauseai-uk`);
  await expect.poll(() => requested.length).toBeGreaterThan(0);
  await expect(banner(page)).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), CONSENT_KEY)).toBe("accepted");
});

test("Declining cookies", { tag: "@phone" }, async ({ page }) => {
  story("Someone opens the privacy page for the first time, and declines cookies.");
  const requested = await analyticsRequests(page);
  await page.goto(`${BASE}/privacy`, { waitUntil: "load" });
  await choose(page, "Decline");
  await frame(page, "The privacy page, after declining");
  expect(requested).toEqual([]);
  story(
    "Nothing of Google's loads as they move around the site, and on the next page they load the banner doesn't come back.",
  );

  // Moving within the site: analytics stays switched off.
  await page.locator('a[href^="/governance"]').first().dispatchEvent("click");
  await expect(page).toHaveURL(/\/governance\/?$/);
  expect(await page.evaluate((key) => (window as unknown as Record<string, unknown>)[key], GA_DISABLED)).toBe(true);

  // A fresh page load never fetches it.
  await page.goto(`${BASE}/what-is-pauseai-uk`, { waitUntil: "load" });
  await expect(banner(page)).toHaveCount(0);
  expect(requested).toEqual([]);
  expect(await page.evaluate((key) => localStorage.getItem(key), CONSENT_KEY)).toBe("declined");
  await frame(page, "The next page");
});

test.describe("after accepting", () => {
  test.use({ storageState: async ({ flowDatabase }, provide) => provide(flowStorageState(flowDatabase, "accepted")) });

  test("Changing your mind clears Google's cookies", async ({ page, context }) => {
    story(
      "Someone who accepted cookies has Google Analytics and Ads cookies. They open Cookie settings at the foot of the page and decline. The cookies go at once.",
    );
    await analyticsRequests(page);
    await page.goto(`${BASE}/privacy`);
    const { hostname } = new URL(page.url());
    await context.addCookies(
      ["_ga", "_ga_DLLRWZCYD7", "_gid", "_gcl_au"].map((name) => ({ name, value: "1", domain: hostname, path: "/" })),
    );
    await page.evaluate(() => localStorage.setItem("_gcl_ls", "{}"));
    await page.getByRole("contentinfo").getByRole("link", { name: "Cookie settings" }).click();
    await frame(page, "The cookie banner, from Cookie settings");
    await choose(page, "Decline");

    expect(await googleCookies(context)).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("_gcl_ls"))).toBeNull();
  });

  test("No analytics on the tools", async ({ page }) => {
    story("Someone has accepted cookies, then opens the tools pages. The tools load no analytics all the same.");
    const requested = await analyticsRequests(page);
    for (const path of ["/tools", "/tools/qr", "/tools/collateral"]) {
      await page.goto(`${BASE}${path}`, { waitUntil: "load" });
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
    await frame(page, "The collateral maker");
    expect(requested).toEqual([]);
  });
});

test.describe("after declining", () => {
  test.use({ storageState: async ({ flowDatabase }, provide) => provide(flowStorageState(flowDatabase, "declined")) });

  test("Accepting after declining", async ({ page }) => {
    story(
      "Someone declined cookies on an earlier visit. Nothing of Google's loads when they come back, until they open Cookie settings and accept.",
    );
    const requested = await analyticsRequests(page);
    await page.goto(`${BASE}/privacy`, { waitUntil: "load" });
    await expect(banner(page)).toHaveCount(0);
    expect(requested).toEqual([]);
    await page.getByRole("contentinfo").getByRole("link", { name: "Cookie settings" }).click();
    await choose(page, "Accept");
    await expect.poll(() => requested.length).toBeGreaterThan(0);
    await frame(page, "The privacy page, after accepting");
    story("Analytics load straight away, and on the next page too.");

    requested.length = 0;
    await page.goto(`${BASE}/what-is-pauseai-uk`);
    await expect.poll(() => requested.length).toBeGreaterThan(0);
    expect(await page.evaluate((key) => localStorage.getItem(key), CONSENT_KEY)).toBe("accepted");
  });
});

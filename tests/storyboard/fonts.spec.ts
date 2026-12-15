import type { Page } from "@playwright/test";
import { UNHINTED_CHROME_ARGS } from "./chrome";
import { BASE, expect, expectConsole, frame, story, test } from "./fixtures";
import { hydrated, layoutSettled } from "./settle";
import type { Section } from "./report/frames";

export const section: Section = { name: "Fonts", part: "Public site", order: 85 };

// Letters as wide as a phone draws them, as the storyboard's own Chrome rounds each to a whole pixel (chrome.ts).
test.use({ launchOptions: { args: UNHINTED_CHROME_ARGS } });

/** Opens `path`, once React has taken it over and its layout, fonts included, has stopped moving. */
async function open(page: Page, path: string) {
  await page.goto(`${BASE}${path}`);
  await hydrated(page);
  await layoutSettled(page, "main");
}

/** The page's whole height. */
async function pageHeight(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollHeight);
}

/** Whether Inter, the text font, has loaded, rather than failed or not yet been asked for. */
async function interLoaded(page: Page): Promise<boolean> {
  return page.evaluate(() => [...document.fonts].some((font) => font.family === "Inter" && font.status === "loaded"));
}

test("The people page before our font arrives @phone", async ({ page }) => {
  story(
    "On a slow connection, the people page shows its stories in a stand-in font until ours arrives. The stand-in is sized to take up the same room, so the page is much the same length either way, and a link to part of it lands where that part ends up.",
  );
  // Inter refused, so the stand-in stays: a frame waits for every font to finish loading.
  const inter = "**/fonts/inter-*.woff2";
  await page.route(inter, (route) => route.abort());
  expectConsole(/net::ERR_FAILED/);
  await open(page, "/people");
  expect(await interLoaded(page)).toBe(false);
  const standIn = await pageHeight(page);
  await frame(page, "The stories in the stand-in font");

  story("Once ours has arrived, the same stories in Inter.");
  await page.unroute(inter);
  await open(page, "/people");
  expect(await interLoaded(page)).toBe(true);
  const ours = await pageHeight(page);
  // Unsized, the stand-in made the page several per cent longer: on a phone, a thousand pixels.
  expect(Math.abs(standIn - ours) / ours).toBeLessThan(0.01);
  await frame(page, "The stories in Inter");
});

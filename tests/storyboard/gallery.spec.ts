import { readFileSync } from "node:fs";
import { BASE, bubbleOpenedOutside, expect, expectConsole, frame, story, test } from "./fixtures";
import { hydrated } from "./settle";
import type { Section } from "./report/frames";

export const section: Section = { name: "Component gallery", part: "Tools and checks", order: 30 };

// The component gallery (app/(sites)/pauseai-uk/(tools)/gallery): its index, then a flow per
// group with a frame of each component, so a change to any component shows
// beside main's, even one no other flow reaches. A frame is one component's
// section, not the group's whole page: a component that grows a line moves
// every one below it, and a picture of the page would differ all the way
// down. Each is pictured alone on the page (`?only=`, GallerySections), so
// a frame costs the same however big its group, as the page is as short as
// the component. So too a frame can be carried from an earlier run on its
// own: a review pictures only the components its change can reach, and
// loads and checks the whole page still. Pressing things is the other
// flows' job, and the examples' own Vitest tests'.

// Each group of the gallery, in its order. A new group fails the first test
// until it's here.
const GROUPS = [
  "tokens",
  "ui",
  "forms",
  "layout",
  "areas",
  "home",
  "blog-donate-events",
  "briefings",
  "campaigns-page",
  "campaigns-letter",
  "pages",
  "march-signup",
  "pausecon",
  "open-letter",
  "email-settings",
  "track-record",
  "sentiment",
  "tools",
  "collateral",
  "collateral-kit",
  "staff-kit",
  "staff-supporters",
  "staff-letters",
  "staff-politicians",
  "staff-mailings-events",
  "staff-broadcasts",
  "staff-admin",
];

/** Opens a gallery page, which search engines are told to leave alone. */
async function open(page: import("@playwright/test").Page, path: string) {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await hydrated(page);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, nofollow/);
}

test("gallery: index", async ({ page }) => {
  story("The gallery's index links to each group of components, in order.");
  await open(page, "/gallery");
  const hrefs = await page
    .getByRole("main")
    .getByRole("listitem")
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(hrefs).toEqual(GROUPS.map((group) => `/gallery/${group}`));
  await frame(page, "The index");
});

for (const group of GROUPS) {
  test(`gallery: ${group}`, async ({ page }) => {
    // The example of an MP's email with its bubble open opens it as the page loads, with nothing to press.
    if (group === "staff-politicians") expectConsole(bubbleOpenedOutside("addresses-7"));
    await open(page, `/gallery/${group}`);
    await expect(page.locator(`[data-gallery-group="${group}"]`)).toBeVisible();
    // STORYBOARD_SPACER, a height in pixels, put above the components: npm run storyboard:determinism
    // pictures every group with it and without, to check that no frame depends on where it's drawn.
    if (process.env.STORYBOARD_SPACER) {
      await page.locator("[data-gallery-sections]").evaluate((sections, height) => {
        const spacer = document.createElement("div");
        spacer.style.height = `${height}px`;
        sections.before(spacer);
      }, Number(process.env.STORYBOARD_SPACER));
    }
    // The attachments' example PDF isn't there to draw, so each ends as a sheet, a blank canvas until pdf.js has found that.
    if (group === "staff-mailings-events") await expect(page.locator("canvas")).toHaveCount(0);
    const sections = page.locator("[data-gallery-sections] > section");
    // Each captioned with its component's name, and its file where two in the group share a name.
    const headings = await sections.evaluateAll((all) =>
      all.map((section) => {
        const h2 = section.querySelector(":scope > .container > h2")!;
        return {
          id: section.id,
          name: h2.firstChild!.textContent!.trim(),
          file: h2.querySelector("span")!.textContent!,
        };
      }),
    );
    expect(headings.length).toBeGreaterThan(0);
    // A frame per component, so a group's flow takes as long as the group is big: the staff kit has seventy. Its
    // time limit grows with it, as a flat one is passed on a busy machine by the biggest group alone.
    test.setTimeout(60_000 + headings.length * 3_000);
    const carry = carriedFrames(`${test.info().project.name}|gallery|gallery: ${group}`);
    for (const { id, name, file } of headings) {
      const shared = headings.filter((other) => other.name === name).length > 1;
      const caption = shared ? `${name} (${file})` : name;
      // Each frame the review carries, once: two components may share a caption and a file.
      const at = carry.findIndex((carried) => carried.caption === caption && carried.file === file);
      const carried = at !== -1 && carry.splice(at, 1).length > 0;
      // The component alone on the page, shown in the browser: the address changes, and nothing is fetched.
      if (!carried) {
        await page.evaluate((only) => history.replaceState(null, "", `?only=${only}`), id);
        await expect(sections).toHaveCount(1);
        // An open letter's crowd walks in when it's shown, so it's pictured once everyone is in place.
        await expect(page.locator('[data-arrived="false"]')).toHaveCount(0);
      }
      await frame(page, caption, { of: page.locator(`[id="${id}"]`), file, carried });
    }
  });
}

/**
 * The frames of the flow `key` that the review carries from the run it
 * chose, rather than picturing them again, as the change can't reach them:
 * STORYBOARD_CARRY names a file of them by flow (scripts/storyboard.mjs).
 * Every other frame is pictured, a component new to the group too.
 */
function carriedFrames(key: string): { caption: string; file: string }[] {
  const file = process.env.STORYBOARD_CARRY;
  if (!file) return [];
  const all = JSON.parse(readFileSync(file, "utf8")) as Record<string, { caption: string; file: string }[]>;
  return [...(all[key] ?? [])];
}

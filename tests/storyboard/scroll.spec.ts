import type { Page } from "@playwright/test";
import { BASE, expect, expectConsole, frame, story, test } from "./fixtures";
import { hydrated, inView, layoutSettled, scrollSettled } from "./settle";
import type { Section } from "./report/frames";

export const section: Section = { name: "Scrolling and links", part: "Public site", order: 80 };

// The smooth scroll visitors get, which the other flows turn off (fixtures.ts, scrollAtOnce).
test.use({ smoothScroll: true });

// In-page scrolling is deliberately all browser behaviour: `scroll-behavior`
// in styles/base.css animates it, `scroll-padding-top` on the root keeps the
// target clear of the sticky nav, and fragment links stay plain anchor
// navigation so they set the hash, push one history entry, and move focus
// themselves. `data-scroll-behavior="smooth"` on <html> makes Next jump
// rather than animate on a route change.
//
// There is no JS correction after load, so these tests also guard that the
// homepage doesn't shift under a target once the browser has scrolled to it.
//
// These tests exist because the previous JS implementation (a delegated click
// handler plus a scroll listener in the former components/ScrollInit.tsx)
// also rewrote location.hash on every scroll, so copying the URL after
// scrolling shared "/#staff" rather than the page.

/**
 * Load a page and wait for it to hydrate before interacting. A click
 * dispatched before hydration can land on a node React is about to replace
 * and quietly do nothing, which showed up as an intermittently dead link.
 * Then for the layout to stop moving (the hero marquee's first images, the
 * fonts), so nothing shifts out from under a click, and for any scroll a
 * deep link started to come to rest.
 *
 * A deep link waits for the load event before anything looks at the page.
 * Chromium tries the jump to the fragment after each layout until the page
 * has loaded, and at phone size it sometimes skips the jump altogether.
 * Polling the page while it loads, each poll a forced layout, makes that
 * likelier: about 1 load in 100 stayed at the top, against none in 800
 * after waiting for load. It is still the browser's own jump that's tested.
 */
async function gotoSettled(page: Page, path = "/") {
  await page.goto(`${BASE}${path}`, { waitUntil: path.includes("#") ? "load" : "domcontentloaded" });
  await hydrated(page);
  await layoutSettled(page, "main");
  await scrollSettled(page);
}

/** Distance from the top of the viewport to the top of #id. */
async function targetOffset(page: Page, id: string): Promise<number> {
  return page.evaluate((elId) => {
    const el = document.getElementById(elId);
    if (!el) throw new Error(`#${elId} not found`);
    return el.getBoundingClientRect().top;
  }, id);
}

/** The page's whole height. */
async function pageHeight(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollHeight);
}

/** Whether Inter, the text font, has loaded, rather than failed or not yet been asked for. */
async function interLoaded(page: Page): Promise<boolean> {
  return page.evaluate(() => [...document.fonts].some((font) => font.family === "Inter" && font.status === "loaded"));
}

async function headerHeight(page: Page): Promise<number> {
  return page.evaluate(() => (document.querySelector("header") as HTMLElement).offsetHeight);
}

/**
 * Scroll-padding should land the target below the sticky nav, not under it.
 * It waits for the target to arrive, as a smooth scroll on a loaded runner can
 * pause for longer than scrollSettled() allows; a target that lands elsewhere,
 * short of it or past it, never arrives, and fails.
 */
async function expectClearOfNav(page: Page, id: string) {
  const header = await headerHeight(page);
  // Its top, or "arrived" once it's below the nav and no further than 120px down.
  const arrived = async () => {
    const top = await targetOffset(page, id);
    return top >= header - 5 && top < 120 ? "arrived" : top;
  };
  await expect.poll(arrived, `#${id} landed just below the ${header}px sticky nav`).toBe("arrived");
}

test.describe("in-page scrolling", () => {
  test("Scrolling and the address bar", async ({ page }) => {
    story(
      "Scrolling down the home page doesn't change the address in the address bar, so copying it shares the page, not the part someone had scrolled to.",
    );
    await gotoSettled(page);
    const before = page.url();

    // Instant: a listener rewriting the hash would fire on these scroll
    // events just as on an animated scroll's, without the wait for one.
    for (const y of [600, 1800, 3200, 5000]) {
      await page.evaluate((v) => window.scrollTo({ top: v, behavior: "instant" }), y);
      await scrollSettled(page);
    }

    expect(page.url()).toBe(before);
  });

  test("A link within the page", async ({ page }) => {
    story(
      "Upcoming events ↓ on the home page scrolls down to the events, which land just below the header, not under it.",
    );
    await gotoSettled(page);
    await page.getByRole("link", { name: "Upcoming events ↓" }).click();
    await expect.poll(() => new URL(page.url()).hash).toBe("#events");
    await scrollSettled(page);

    await expectClearOfNav(page, "events");
    await frame(page, "The events, below the header");
  });

  test("Back, after a link within the page", async ({ page }) => {
    story("After following Upcoming events ↓, Back takes the address back to the home page without #events.");
    await gotoSettled(page);
    await page.getByRole("link", { name: "Upcoming events ↓" }).click();
    await expect.poll(() => new URL(page.url()).hash).toBe("#events");
    await scrollSettled(page);

    await page.goBack();
    await expect.poll(() => new URL(page.url()).hash).toBe("");
    await scrollSettled(page);
  });

  test("Tab, after a link within the page", async ({ page }) => {
    story("After following Upcoming events ↓, pressing Tab carries on from the events, not from the top of the page.");
    // The old preventDefault + scrollIntoView moved the viewport but left the
    // tab position in the hero, so a keyboard user who followed the link then
    // tabbed straight back into the nav. Native fragment navigation sets the
    // sequential focus navigation starting point to the target: the target
    // itself is not focusable, so this shows up on the next Tab, not in
    // document.activeElement.
    await gotoSettled(page);
    await page.getByRole("link", { name: "Upcoming events ↓" }).click();
    await expect.poll(() => new URL(page.url()).hash).toBe("#events");
    await scrollSettled(page);

    await page.keyboard.press("Tab");

    const focusIsAfterTarget = await page.evaluate(() => {
      const target = document.getElementById("events");
      const active = document.activeElement;
      if (!target || !active) return false;
      // Either inside the target, or somewhere later in the document — both
      // mean the tab position followed the link rather than staying above it.
      return target.contains(active) || !!(target.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(focusIsAfterTarget).toBe(true);
  });

  test("A link to part of a page", async ({ page }) => {
    story("Opening a link to Share your story on the people page lands on that section, just below the header.");
    await gotoSettled(page, "/people#share-your-story");

    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expectClearOfNav(page, "share-your-story");
    await frame(page, "Share your story, on the people page");
  });

  test("The people page before our font arrives", async ({ page }) => {
    story(
      "On a slow connection, the people page shows its stories in a stand-in font until ours arrives. The stand-in is sized to take up the same room, so the page is much the same length either way, and a link to part of it lands where that part ends up.",
    );
    // Inter refused, so the stand-in stays: a frame waits for every font to finish loading.
    const inter = "**/fonts/inter-*.woff2";
    await page.route(inter, (route) => route.abort());
    expectConsole(/net::ERR_FAILED/);
    await gotoSettled(page, "/people");
    expect(await interLoaded(page)).toBe(false);
    const standIn = await pageHeight(page);
    await frame(page, "The stories in the stand-in font");

    story("Once ours has arrived, the same stories in Inter.");
    await page.unroute(inter);
    await gotoSettled(page, "/people");
    expect(await interLoaded(page)).toBe(true);
    const ours = await pageHeight(page);
    // Unsized, the stand-in made the page several per cent longer: on a phone, a thousand pixels.
    expect(Math.abs(standIn - ours) / ours).toBeLessThan(0.01);
    await frame(page, "The stories in Inter");
  });

  test("A link to part of another page", async ({ page }) => {
    story("A link on the home page to Share your story opens the people page at that section, below the header.");
    await gotoSettled(page);
    await page.click('a[href="/people#share-your-story"]');
    // Polling the URL rather than page.waitForURL: this is a client-side
    // router navigation, so there is no document navigation for waitForURL's
    // default "load" wait to resolve against.
    await expect.poll(() => page.url(), { timeout: 15_000 }).toMatch(/\/people#share-your-story$/);
    await layoutSettled(page, "#share-your-story");
    await scrollSettled(page);
    await expectClearOfNav(page, "share-your-story");
  });

  test("A link far down the home page", async ({ page }) => {
    story(
      "A link to Join PauseAI UK, far down the home page, lands there. It stays put while the map and the photos above it finish loading.",
    );
    // #join sits below the local groups map and the people carousel, each of
    // which could change height after load. Nothing re-scrolls afterwards, so
    // any late shift shows up as drift.
    await gotoSettled(page, "/#join");
    await expectClearOfNav(page, "join");

    // Everything the page loads is in (the images, the embed), then the
    // target must not have moved.
    const settled = await targetOffset(page, "join");
    await page.waitForLoadState("networkidle");
    await layoutSettled(page, "#join");
    expect(Math.abs((await targetOffset(page, "join")) - settled)).toBeLessThan(2);
    await frame(page, "Join PauseAI UK, on the home page");
  });

  test("Jumping to part of another page", async ({ page }) => {
    story(
      "More ways to get involved, at the foot of the theory of change page, opens the home page at Join PauseAI UK. It jumps straight there, rather than gliding down the page.",
    );
    await gotoSettled(page, "/theory-of-change");
    // By name: on a phone the closed menu holds an invisible Join link to the
    // same place, which a bare href selector matches first and waits on.
    const link = page.getByRole("link", { name: "More ways to get involved" });
    // The link is at the foot of the page, so get there before recording:
    // a click scrolls to it first, and that scroll isn't the one under test.
    await inView(link);
    const start = Math.round(await scrollSettled(page));
    // Record scrollY every frame across the route change. The window
    // survives a client-side navigation, so the recorder keeps running.
    await page.evaluate(() => {
      const w = window as typeof window & { __scrollYs?: number[] };
      w.__scrollYs = [];
      const start = performance.now();
      const tick = () => {
        w.__scrollYs!.push(Math.round(window.scrollY));
        if (performance.now() - start < 20_000) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await link.click();
    await expect.poll(() => page.url(), { timeout: 15_000 }).toMatch(/\/#join$/);
    await layoutSettled(page, "#join");
    await scrollSettled(page);
    await expectClearOfNav(page, "join");

    // A jump goes from where the link was straight to the target. An animation
    // passes through positions in between, which a check of where it ended
    // misses.
    const ys = await page.evaluate(() => (window as typeof window & { __scrollYs: number[] }).__scrollYs);
    const final = ys[ys.length - 1];
    const inBetween = new Set(ys.filter((y) => Math.abs(y - start) > 2 && Math.abs(y - final) > 2));
    expect([...inBetween], "scrolled through intermediate positions").toEqual([]);
  });

  test("The footer's cookie link", async ({ page }) => {
    story(
      "Cookie settings in the footer opens the cookie banner and leaves the page where it was, not back at the top.",
    );
    // It is an href="#": CookieConsent calls preventDefault itself, so
    // following it mustn't jump to the top.
    await gotoSettled(page);
    await page.evaluate(() => window.scrollTo(0, 2000));
    await scrollSettled(page);

    await page.getByRole("link", { name: "Cookie settings" }).click();

    await expect(page.getByRole("dialog", { name: "Cookie consent" })).toBeVisible();
    // A jump to the top would be under way by now, or done.
    await scrollSettled(page);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1500);
  });
});

test.describe("reduced motion", () => {
  test("Less motion", async ({ page }) => {
    story("For someone whose device is set to reduce motion, links within a page jump rather than glide.");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoSettled(page);

    const behavior = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
    expect(behavior).toBe("auto");
  });
});

test.describe("onboarding embed", () => {
  test("The sign-up form getting shorter", async ({ page }) => {
    story(
      "Someone is reading further down the home page when the sign-up form above them gets shorter. The page doesn't scroll back up to the form.",
    );
    // The embed brings its own top back into view when a step gets shorter.
    // A reflow before anyone has touched the form (a late font, the iOS
    // toolbar resizing the viewport) also shrinks it, and mustn't yank the
    // page down to the form unprompted.
    await gotoSettled(page);
    await page.evaluate(() => window.scrollTo(0, document.getElementById("get-involved")!.offsetTop));
    const before = await scrollSettled(page);

    // Stand in for the embed's own height reports. The origin check means a
    // postMessage from this page is ignored, so dispatch a MessageEvent that
    // claims the embed's origin; this reaches the same listener. The second,
    // shorter height comes after the embed's settle delay (400ms in
    // OnboardingFormEmbed.tsx), as a step change would, not in the burst.
    await page.evaluate(() => {
      const send = (height: number) =>
        window.dispatchEvent(new MessageEvent("message", { data: { height }, origin: "https://pauseai.info" }));
      send(1200);
      return new Promise<void>((resolve) =>
        // eslint-disable-next-line site/no-restricted-syntax -- the second height comes after the embed's own 400ms settle delay
        setTimeout(() => {
          send(700);
          resolve();
        }, 600),
      );
    });
    // Had the page scrolled back to the form, the scroll would be under way now.
    await scrollSettled(page);

    // The form above got 500px shorter, so the page may shift by that much;
    // what must not happen is a scroll back up to the form itself.
    const formTop = await targetOffset(page, "join");
    expect(formTop, "page scrolled back to the form").toBeLessThan(-200);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before - 600);
  });
});

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { landOnFragment } from "./landOnFragment";

// A page tall enough to scroll, with an anchor far down it, opened at `hash`.
let page: HTMLElement;

function openAt(hash: string) {
  history.replaceState(null, "", `${location.pathname}${location.search}${hash}`);
}

/** The fonts' promise settled, and its callbacks run. */
const fontsIn = () => document.fonts.ready.then(() => new Promise((done) => setTimeout(done)));

/** The anchor's distance from the window's top, to the pixel. */
const anchorTop = () => Math.round(document.getElementById("far")!.getBoundingClientRect().top);

/** Where the anchor belongs: below the header, by the page's scroll-padding (styles/base.css). */
const below = () => Math.round(parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop));

beforeEach(() => {
  page = document.createElement("div");
  page.innerHTML = `<div style="height: 3000px"></div><h2 id="far">Far down</h2><div style="height: 3000px"></div>`;
  document.body.append(page);
  document.documentElement.style.scrollBehavior = "auto";
  window.scrollTo(0, 0);
});

afterEach(() => {
  page.remove();
  openAt("");
  window.scrollTo(0, 0);
});

describe("landOnFragment", () => {
  it("lands on the anchor once the fonts are in, where the browser didn't", async () => {
    openAt("#far");
    landOnFragment();
    await fontsIn();
    expect(anchorTop()).toBe(below());
  });

  it("puts it back where it belongs when the browser's jump went past it", async () => {
    // A smooth scroll aimed before what's above it got a line shorter ends a line too far.
    openAt("#far");
    document.getElementById("far")!.scrollIntoView({ block: "start" });
    window.scrollBy(0, 26);
    expect(anchorTop()).toBe(below() - 26);
    landOnFragment();
    await fontsIn();
    expect(anchorTop()).toBe(below());
  });

  it("leaves a visitor who has scrolled, tapped or pressed a key where they are", async () => {
    openAt("#far");
    for (const event of ["wheel", "touchstart", "keydown", "pointerdown"]) {
      landOnFragment();
      window.dispatchEvent(new Event(event));
      await fontsIn();
      expect(window.scrollY, event).toBe(0);
    }
  });

  it("does nothing once stopped, as when the header goes", async () => {
    openAt("#far");
    landOnFragment()();
    await fontsIn();
    expect(window.scrollY).toBe(0);
  });

  it("does nothing for a page opened without an anchor, or at one it doesn't have", async () => {
    for (const hash of ["", "#", "#postcode=ZZ99ZZ"]) {
      openAt(hash);
      landOnFragment()();
      await fontsIn();
      expect(window.scrollY, hash).toBe(0);
    }
  });
});

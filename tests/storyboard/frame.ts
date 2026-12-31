import { test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { LOCAL_URL } from "../checkout.mjs";
import { loopbackOrigins } from "@/lib/server/fixtures/fixture-env.mjs";
import type { PlaceholderText } from "./report/frames";
import { iconsLevelWithWords } from "./icons-level";
import { tableDatesOnOneLine } from "./table-dates";
import { atRest } from "./settle";

/**
 * A frame of the storyboard: a caption, saying what the picture shows, and, when the run takes screenshots
 * (STORYBOARD_SHOTS=1, set by scripts/storyboard.mjs), a screenshot of the
 * page as it is now. The gate takes none, so a frame costs it nothing. Put one
 * after each thing a person would see; the checks go between them.
 * tests/storyboard/report/ turns them into the page.
 *
 * A page at the top is pictured whole, so its layout can be checked. Once a
 * person has scrolled, or a step has scrolled them (to a form field, an
 * anchor), only the window is pictured: where they are is the point of the
 * frame, and a full-page picture of a scrolled page puts the sticky header
 * wherever the scroll was. So too while a menu or a dialog is open: it's
 * placed against the window, and a full-page picture, which Chromium takes
 * by resizing the window, sometimes caught it placed against a passing size.
 *
 * `of` pictures one element, exactly (a component in the gallery), with
 * the page at the top so the sticky header is never over it, and the
 * element on a whole pixel and a layer of its own (alone). `window`
 * pictures only the window, for a page too long to picture whole. `hover` puts the pointer over an element, and keeps it
 * there for the picture, in place of moving it out of the way.
 *
 * `file`, in the gallery, is the file of the component the frame pictures,
 * which the review works out a change's reach to the frame by
 * (scripts/storyboard-reach.mjs, galleryParts). `carried` takes no picture:
 * the review has found that its change can't reach the frame, and fills in
 * the picture of the run it carries the rest from (fillCarried,
 * scripts/storyboard-store.mjs).
 *
 * Each frame records the path of the page it shows, so a review can name the
 * page, and the placeholders it pictures (placeholdersOnPage), for
 * `npm run copy` to show the copy waiting for approval where it appears.
 *
 * Every frame first waits for the page to be at rest (atRest, in settle.ts):
 * styled, and still. So its checks and its picture see the page as it ends
 * up, not partway through a scroll, a late re-render or a load. Every
 * frame of a staff page on the desktop, pictured or not, then fails the
 * flow if a date in one of its tables is on two lines (table-dates.ts).
 */
export async function frame(
  page: Page,
  caption: string,
  {
    of,
    window: windowOnly = false,
    hover,
    file,
    carried = false,
  }: { of?: Locator; window?: boolean; hover?: Locator; file?: string; carried?: boolean } = {},
): Promise<void> {
  const info = test.info();
  const index = info.annotations.filter((a) => a.type === "frame").length + 1;
  info.annotations.push({ type: "frame", description: caption });
  const { pathname, search } = new URL(page.url());
  info.annotations.push({ type: "frame path", description: pathname + search });
  // Each said of the frame just recorded (tests/storyboard/report/reporter.ts).
  if (file) info.annotations.push({ type: "frame file", description: file });
  if (carried) info.annotations.push({ type: "frame carried" });
  await atRest(page);
  await tableDatesOnOneLine(page);
  await iconsLevelWithWords(page);
  if (process.env.STORYBOARD_SHOTS !== "1" || carried) return;

  // The pointer is wherever the last click left it, which, as the page
  // changes under it, is sometimes over a link or a select and sometimes
  // not: a hover style that differs between runs. Out of the way first.
  await (hover ? hover.hover() : page.mouse.move(0, 0).catch(() => {}));

  const putBack = await showOrigin(page);
  try {
    await picture(page, index, caption, { of, windowOnly, hovered: hover !== undefined });
  } finally {
    await putBack();
  }
}

/** The picture `frame` takes, once the pointer is out of the way and the page shows SHOWN_ORIGIN. */
async function picture(
  page: Page,
  index: number,
  caption: string,
  { of, windowOnly, hovered }: { of?: Locator; windowOnly: boolean; hovered: boolean },
): Promise<void> {
  const info = test.info();
  // Images below the fold load first, and the fonts, so the picture is of the
  // finished page; and any smooth scroll (a field scrolled into view, an
  // anchor) has come to rest, so it's of the place it ends up. What's made
  // ready to be drawn is only what's pictured, the element `of` when there is
  // one, so a frame of one example costs the same however big its page.
  const root = of ? await of.elementHandle() : null;
  await filmsAtStart(page);
  const inWindow = await page
    .evaluate(async (root) => {
      const pictured = root ?? document.body;
      for (const img of document.querySelectorAll("img[loading=lazy]")) img.setAttribute("loading", "eager");
      await document.fonts.ready;
      // A select laid out before its font arrived keeps its text where the
      // fallback font put it, a pixel off, until it's laid out again.
      for (const select of pictured.querySelectorAll("select")) {
        const display = select.style.display;
        select.style.display = "none";
        void select.offsetHeight;
        select.style.display = display;
      }
      await Promise.all(
        [...document.images].map((img) =>
          img.complete
            ? undefined
            : new Promise<void>((done) => img.addEventListener("load", () => done(), { once: true })),
        ),
      );
      // Loaded isn't decoded: an image painted before it is can be drawn a
      // shade differently, a few pixels off between runs.
      const images = [...pictured.querySelectorAll("img")];
      await Promise.all(images.map((img) => img.decode().catch(() => {})));
      // An image shown small and also, elsewhere, large (the gallery's post
      // cards) can show either file: Chromium takes a larger candidate of a
      // srcset in place of the one it would pick if it has the larger in its
      // cache, so which it shows turns on what loaded first. So each is left
      // only the one Chromium picks with nothing cached: the first at least
      // as dense as the screen, at the width its `sizes` gives.
      const pick = (el: HTMLImageElement | HTMLSourceElement) => {
        const candidates = el.srcset.split(/,\s+/).map((candidate) => {
          const [address, size = "1x"] = candidate.trim().split(/\s+/);
          return { address, size };
        });
        if (candidates.length < 2) return;
        // How wide `sizes` says it's shown: the length after the first condition that holds, or the one with none.
        const lengths = (el.sizes || "100vw").split(/,(?![^(]*\))/).map((entry) => {
          const text = entry.trim();
          // The length starts at the last space outside brackets, as a condition and a calc() have spaces in theirs.
          let [depth, start] = [0, 0];
          for (const [at, letter] of [...text].entries()) {
            if (letter === "(") depth++;
            else if (letter === ")") depth--;
            else if (letter === " " && depth === 0) start = at;
          }
          return { condition: text.slice(0, start), length: text.slice(start).trim() };
        });
        const ruler = document.createElement("div");
        ruler.style.cssText = `position: fixed; visibility: hidden; width: ${lengths.find(({ condition }) => !condition || matchMedia(condition).matches)!.length}`;
        document.body.append(ruler);
        const width = ruler.getBoundingClientRect().width;
        ruler.remove();
        const dense = candidates
          .map(({ address, size }) => ({
            only: `${address} ${size}`,
            density: size.endsWith("w") ? parseFloat(size) / width : parseFloat(size),
          }))
          .sort((a, b) => a.density - b.density);
        el.srcset = (dense.find(({ density }) => density >= devicePixelRatio) ?? dense.at(-1)!).only;
      };
      const chosen = images.filter((img) => img.srcset || img.closest("picture"));
      for (const img of chosen) {
        for (const el of [img, ...(img.closest("picture")?.querySelectorAll("source") ?? [])]) pick(el);
      }
      // The choice is made a moment after the attribute is set.
      await new Promise((done) => setTimeout(done, 0));
      await Promise.all(
        chosen.map((img) =>
          img.complete
            ? undefined
            : new Promise<void>((done) => {
                img.addEventListener("load", () => done(), { once: true });
                img.addEventListener("error", () => done(), { once: true });
              }),
        ),
      );
      await Promise.all(chosen.map((img) => img.decode().catch(() => {})));
      // So too a CSS background image (the photo library's thumbnails), which
      // isn't one of the page's images: one of each, loaded and decoded.
      const backgrounds = new Set<string>();
      for (const el of [pictured, ...pictured.querySelectorAll("*")]) {
        for (const [, url] of getComputedStyle(el).backgroundImage.matchAll(/url\("(.+?)"\)/g)) backgrounds.add(url);
      }
      await Promise.all(
        [...backgrounds].map((url) => {
          const img = new Image();
          img.src = url;
          return img.decode().catch(() => {});
        }),
      );
      // An element is pictured from the top of the page, which is scrolled
      // there next, so where a scroll comes to rest is no matter.
      if (root) return false;
      // At rest means the same place for three ticks in a row (settle.ts,
      // scrollSettled): an anchor's smooth scroll starts a tick or two after
      // the click on a slow machine, and one tick of no movement caught the
      // picture before it had begun.
      const tick = () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done, 50)));
      for (let last = -1, same = 0, tries = 0; tries < 40 && same < 3; tries++) {
        same = window.scrollY === last ? same + 1 : 1;
        last = window.scrollY;
        await tick();
      }
      // At a whole pixel: a fraction left by scrolling to an element is
      // rounded differently for the sticky sidebar than for the page, so it
      // lands a pixel off when anything above moves by less than one.
      if (!Number.isInteger(window.scrollY)) window.scrollTo({ top: Math.round(window.scrollY), behavior: "instant" });
      return window.scrollY > 0 || document.querySelector(":popover-open, dialog:modal") !== null;
    }, root)
    .catch(() => {
      // An image that never loads, or a page that navigated away: take the picture anyway.
      return false;
    });
  await videoControlsStill(page, Boolean(of) || !(inWindow || windowOnly));
  if (of) {
    const scrolled = await page.evaluate(() => {
      const was = window.scrollY;
      window.scrollTo({ top: 0, behavior: "instant" });
      return was !== 0;
    });
    // The scroll can set the page going again, as anything an
    // IntersectionObserver shows or hides as it comes into view does, and
    // the picture is of the page once it's still. A page at the top already,
    // as the gallery's is from one example to the next, was at rest already.
    if (scrolled) await atRest(page);
    const was = await alone(of);
    // After the scroll and the move, so what's painted is where it will be.
    await repaint(page, hovered);
    try {
      const box = (await of.boundingBox())!;
      await attachPlaceholders(page, index, { x: -box.x, y: -box.y, scrolled: false });
      const body = await page.screenshot({
        fullPage: true,
        ...SHOT,
        clip: { x: box.x, y: box.y, width: box.width, height: box.height },
      });
      await info.attach(`frame ${index}: ${caption}`, { body, contentType: "image/png" });
    } finally {
      await putBack(of, was);
    }
    return;
  }
  await repaint(page, hovered);
  const windowShot = inWindow || windowOnly;
  await attachPlaceholders(page, index, { x: 0, y: 0, scrolled: !windowShot });
  const body = windowShot ? await page.screenshot(SHOT) : await wholePage(page);
  await info.attach(`frame ${index}: ${caption}`, { body, contentType: "image/png" });
}

/**
 * Paints the page afresh where it is now, once it's where it will be
 * pictured. Chromium keeps the raster it made of a layer of the page (a
 * sticky sidebar or header, a fixed bar, a table that scrolls sideways, and
 * what's drawn over them) from before the page last moved, so its text and
 * edges could be a pixel up or down: between runs, after a scroll, or between
 * a gallery component pictured below content of one height and another.
 * Hidden for a tick and shown again, everything is painted where it is. Not
 * what holds the focus or an open menu (the site header's), which hiding
 * would close, nor, when the frame is of the pointer `hovered` over
 * something, what it's over, which hiding would move it off.
 */
async function repaint(page: Page, hovered: boolean): Promise<void> {
  await page
    .evaluate(async (hovered) => {
      const tick = () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done, 50)));
      const hide = document.createElement("style");
      hide.textContent = `body *:not(:focus-within, :has(:popover-open)${hovered ? ", :hover" : ""}) { visibility: hidden !important; }`;
      document.head.append(hide);
      await tick();
      hide.remove();
      // What holds the focus stays shown, so a selection in it is drawn as
      // it was: after an editor changes what's selected, sometimes without
      // it. Set again, it's drawn where it is. Only there: set in an editor
      // without the focus, it would give it the focus.
      const selection = getSelection()!;
      const focused = document.activeElement;
      if (focused && focused !== document.body && focused.contains(selection.anchorNode)) {
        const ranges = Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i));
        selection.removeAllRanges();
        for (const range of ranges) selection.addRange(range);
      }
      await tick();
    }, hovered)
    // A page that navigated away: take the picture anyway.
    .catch(() => {});
}

/**
 * Puts each film that plays by itself (FreezeFilm) back to how it was before
 * it played, and keeps it there, so its picture is always of its still. A
 * page pictured whole is made as tall as it is, which would bring the film
 * on screen and set it going. A flow checks it plays before its frame.
 */
async function filmsAtStart(page: Page): Promise<void> {
  await page
    .evaluate(() => {
      for (const film of document.querySelectorAll<HTMLVideoElement>("video[data-plays-itself]")) {
        film.play = () => Promise.reject(new DOMException("Held still for a picture", "NotAllowedError"));
        // Not load(), which starts fetching a film whatever its preload says, so its controls would show how
        // much had come by the time of the picture. Its address set again puts it back without fetching.
        film.src = film.currentSrc;
      }
    })
    // A page that navigated away: take the picture anyway.
    .catch(() => {});
}

/** How long a video's controls are given to come to rest before the picture is taken anyway. */
const VIDEO_STILL_TIME = 5_000;

/**
 * Waits for the controls of each video on the page to stop moving. For a
 * second or two after a page loads, Chromium turns a loading spinner in the
 * middle of a video with controls (the march page's film), inside the
 * video, where the page's styles can't reach it, so a picture taken then
 * catches it partway round. Two pictures of a video a moment apart that are
 * the same say it's stopped.
 *
 * A page pictured whole (`whole`) is pictured here whole too, as the video
 * may be below the window. Otherwise only the part of each video in the
 * window is, as a full-page picture resizes the window, which moves a menu
 * or a dialog placed against it.
 */
async function videoControlsStill(page: Page, whole: boolean): Promise<void> {
  const boxes = await page
    .evaluate((whole) => {
      const shown = [];
      for (const video of document.querySelectorAll("video[controls]")) {
        const box = video.getBoundingClientRect();
        const top = whole ? box.top + window.scrollY : Math.max(box.top, 0);
        const bottom = whole ? box.bottom + window.scrollY : Math.min(box.bottom, window.innerHeight);
        if (box.width > 0 && bottom > top) shown.push({ x: box.left, y: top, width: box.width, height: bottom - top });
      }
      return shown;
    }, whole)
    // A page that navigated away: take the picture anyway.
    .catch(() => []);
  for (const clip of boxes) {
    const until = Date.now() + VIDEO_STILL_TIME;
    let last = await page.screenshot({ ...SHOT, fullPage: whole, clip });
    while (Date.now() < until) {
      await page.waitForTimeout(250);
      const next = await page.screenshot({ ...SHOT, fullPage: whole, clip });
      if (next.equals(last)) break;
      last = next;
    }
  }
}

/** The inline styles `alone` changes, as they were, for `putBack`. */
type Styles = { root: string | null; element: string | null };

/**
 * Readies an element to be pictured alone, so that its picture is the same
 * wherever the content above left it (a gallery component, below one that
 * grew), and gives the inline styles it changes, as they were, to put back.
 *
 * It's moved onto a whole pixel: text and curves are drawn a shade
 * differently at each fraction of one. The whole page is moved, by padding on
 * the root (the margin on the right takes back the width the padding on the
 * left takes), so the element is laid out there, every box in it where it
 * would be had the content above come to a whole number. Moving the element
 * alone, by `position: relative`, isn't the same: that move is made as
 * Chromium paints, after layout, and a pill's rounded edge comes out a shade
 * different with each fraction it makes up.
 *
 * And it's drawn on a layer of its own (`will-change: transform`), so it's
 * drawn from its own top left. Drawn as part of the page, a photo, a gradient
 * or a curve comes out a shade different at each place on the page. A
 * layer makes the element the containing block of a fixed element in it, as
 * a gallery stage already is.
 */
async function alone(element: Locator): Promise<Styles> {
  return element.evaluate(async (el: HTMLElement) => {
    const root = document.documentElement;
    const was = { root: root.getAttribute("style"), element: el.getAttribute("style") };
    const rect = el.getBoundingClientRect();
    const x = Math.ceil(rect.left) - rect.left;
    const y = Math.ceil(rect.top) - rect.top;
    const style = getComputedStyle(root);
    root.style.paddingTop = `${parseFloat(style.paddingTop) + y}px`;
    root.style.paddingLeft = `${parseFloat(style.paddingLeft) + x}px`;
    root.style.marginRight = `${parseFloat(style.marginRight) - x}px`;
    el.style.willChange = "transform";
    await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    return was;
  });
}

/** Puts back the inline styles `alone` changed. */
async function putBack(element: Locator, was: Styles): Promise<void> {
  await element.evaluate((el: HTMLElement, styles: Styles) => {
    for (const [node, style] of [
      [document.documentElement, styles.root],
      [el, styles.element],
    ] as const) {
      if (style === null) node.removeAttribute("style");
      else node.setAttribute("style", style);
    }
  }, was);
}

/**
 * The placeholders the page shows, attached to the frame as `placeholders <index>` for
 * the reporter, if there are any.
 */
async function attachPlaceholders(page: Page, index: number, origin: Origin): Promise<void> {
  const found = await page.evaluate(placeholdersOnPage, origin).catch((): PlaceholderText[] => []);
  if (found.length === 0) return;
  await test.info().attach(`placeholders ${index}`, { body: JSON.stringify(found), contentType: "application/json" });
}

/**
 * Where the picture's top left is: `x` and `y` are added to each box, and
 * `scrolled` adds the page's scroll too, for a picture of the whole page.
 */
type Origin = { x: number; y: number; scrolled: boolean };

/**
 * Every visible piece of placeholder copy on the page (PlaceholderText in
 * report/frames.ts), run in the page. It only reads: the text and boxes of
 * the page as it is, so the picture is the same with it or without.
 *
 * A placeholder runs from its mark to the next, or to the end of the block it's in:
 * the nearest element around it that isn't inline, so copy split across a
 * link or a <strong> reads as one, as it does in JSX. A box is a text node's,
 * or a line's in one with line breaks (a plain-text email's <pre>). A field's
 * placeholder or value, and a select's chosen option, are boxed by the field.
 */
function placeholdersOnPage({ x, y, scrolled }: Origin): PlaceholderText[] {
  const MARK = "\u2042";
  const dx = x + (scrolled ? window.scrollX : 0);
  const dy = y + (scrolled ? window.scrollY : 0);
  const visible = (element: Element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  // Text never shown as it stands: a field's is read from the field, below.
  const unseen = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "TEXTAREA", "OPTION", "OPTGROUP"]);
  const shows = (element: Element | null) => element !== null && !unseen.has(element.tagName) && visible(element);
  const box = (at: number, rect: DOMRect): PlaceholderText["boxes"][number] => [
    at,
    Math.round(rect.x + dx),
    Math.round(rect.y + dy),
    Math.round(rect.width),
    Math.round(rect.height),
  ];
  const found: PlaceholderText[] = [];

  // From the mark at `from` in `start` to the next mark or the end of its block.
  const stretch = (start: Text, from: number): PlaceholderText => {
    let block = start.parentElement!;
    while (block.parentElement && getComputedStyle(block).display === "inline") block = block.parentElement;
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    walker.currentNode = start;
    let text = "";
    const boxes: PlaceholderText["boxes"] = [];
    for (let node: Text | null = start, at = from; node; node = walker.nextNode() as Text | null, at = 0) {
      if (node !== start && !shows(node.parentElement)) continue;
      const next = node.data.indexOf(MARK, node === start ? at + 1 : at);
      const end = next === -1 ? node.data.length : next;
      // A piece a line, so a box is never wider than the text it holds.
      for (let lineStart = at; lineStart < end;) {
        const newline = node.data.indexOf("\n", lineStart);
        const lineEnd = newline === -1 || newline >= end ? end : newline + 1;
        let piece = node.data.slice(lineStart, lineEnd).replace(/[\s\u00a0]+/g, " ");
        if (text.endsWith(" ") && piece.startsWith(" ")) piece = piece.slice(1);
        const range = document.createRange();
        range.setStart(node, lineStart);
        range.setEnd(node, lineEnd);
        const rect = range.getBoundingClientRect();
        if (piece && rect.width > 0 && rect.height > 0) boxes.push(box(text.length, rect));
        text += piece;
        lineStart = lineEnd;
      }
      if (next !== -1) break;
    }
    return { text: text.trim(), boxes };
  };

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (!node.data.includes(MARK) || !shows(node.parentElement)) continue;
    for (let at = node.data.indexOf(MARK); at !== -1; at = node.data.indexOf(MARK, at + 1)) {
      const placeholder = stretch(node, at);
      if (placeholder.boxes.length > 0) found.push(placeholder);
    }
  }
  for (const field of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    "input, textarea, select",
  )) {
    const shown =
      field instanceof HTMLSelectElement ? (field.selectedOptions[0]?.text ?? "") : field.value || field.placeholder;
    const rect = field.getBoundingClientRect();
    if (!shown.includes(MARK) || !visible(field) || rect.width === 0 || rect.height === 0) continue;
    const text = shown
      .slice(shown.indexOf(MARK))
      .replace(/[\s\u00a0]+/g, " ")
      .trim();
    found.push({ text, boxes: [box(0, rect)] });
  }
  return found;
}

/**
 * A line of the flow's story, told around its frames: what the person does
 * next, and why, as anyone who has used the site would say it. The review
 * page shows it above the next frame; a line after the last frame ends the
 * flow. The captions say only what's on the screen, and the flow's title
 * only names it, so the story is where the flow is explained.
 */
export function story(text: string): void {
  test.info().annotations.push({ type: "story", description: text });
}

/**
 * Every picture is a pixel to a CSS pixel, on a phone's high-density screen
 * too: the layout is what a frame is for, and a phone's at its own density
 * is nine times the pixels to take, store and compare.
 */
const SHOT = { animations: "disabled", scale: "css" } as const;

/** The tallest piece of a page, in CSS pixels, that Chromium pictures in one go. */
const SLICE = 4000;

/**
 * The time a slice is given on top of the test's own. A slice takes a
 * second or two, and longer while the machine is busy, so a page of dozens
 * (the gallery's staff group, 35 on a desktop) would otherwise use up the
 * test's minute on pictures alone.
 */
const SLICE_TIME = 5000;

/**
 * The whole page. Chromium leaves some tiles of a very tall page unpainted
 * when it pictures it in one go (the gallery's pages group, 120,000px tall
 * on a phone, lost a different few 512px squares each run), so a page taller
 * than SLICE is pictured a slice at a time and the slices put together,
 * the test given SLICE_TIME more for each.
 */
async function wholePage(page: Page): Promise<Buffer> {
  const { width, height } = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  if (height <= SLICE) return page.screenshot({ fullPage: true, ...SHOT });
  const info = test.info();
  info.setTimeout(info.timeout + Math.ceil(height / SLICE) * SLICE_TIME);
  const slices: { top: number; body: Buffer }[] = [];
  for (let top = 0; top < height; top += SLICE) {
    const clip = { x: 0, y: top, width, height: Math.min(SLICE, height - top) };
    slices.push({ top, body: await page.screenshot({ fullPage: true, ...SHOT, clip }) });
  }
  return sharp({
    create: { width, height, channels: 4, background: "#00000000" },
    limitInputPixels: false,
  })
    .composite(slices.map(({ top, body }) => ({ input: body, left: 0, top })))
    .png()
    .toBuffer();
}

/** The site's address in a frame: a domain reserved for examples (RFC 2606), so it can't pass for a working link. */
const SHOWN_ORIGIN = "https://pauseai.example.org";

/**
 * Each address of the build's, and what a frame shows in its place: the
 * build's own as SHOWN_ORIGIN, and each other organisation's
 * (loopbackOrigins()) by the first word of its own address there, as
 * March to Freeze AI's is https://marchtofreeze.example.org.
 */
const SHOWN_ORIGINS = [
  { from: new URL(LOCAL_URL).origin, to: SHOWN_ORIGIN },
  ...Object.entries(loopbackOrigins(LOCAL_URL)).map(([host, origin]) => ({
    from: origin,
    to: `https://${host.split(".")[0]}.example.org`,
  })),
];

/**
 * Puts what SHOWN_ORIGINS shows in place of each of the server's addresses
 * wherever the page's text shows one, and gives back what puts the text
 * back as it was, so the flow goes on with the page it had. A link the site
 * writes out in full (in an email, a text, a staff page's copy of a text)
 * has the address of the server that wrote it, and each checkout serves its
 * build on its own port, so the same frame was pictured differently on main
 * and on a branch. Only what's shown changes: a link's target is never
 * pictured.
 */
async function showOrigin(page: Page): Promise<() => Promise<void>> {
  const swaps = await page
    .evaluateHandle((shown) => {
      const undo: (() => void)[] = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        if (!shown.some(({ from }) => node!.data.includes(from))) continue;
        const text = node;
        const data = text.data;
        text.data = shown.reduce((words, { from, to }) => words.replaceAll(from, to), data);
        undo.push(() => {
          text.data = data;
        });
      }
      return undo;
    }, SHOWN_ORIGINS)
    // A page that navigated away: take the picture anyway.
    .catch(() => undefined);
  return async () => {
    await swaps
      ?.evaluate((undo) => undo.forEach((step) => step()))
      // A page the picture navigated away from, or one closed.
      .catch(() => {});
  };
}

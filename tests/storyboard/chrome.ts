// The storyboard's Chrome (playwright.config.ts, launchOptions).

/**
 * Chrome takes shortcuts that make a frame depend on what it happened to
 * draw before, so a frame differed from run to run (the attachment
 * thumbnails on a phone). These turn them off, as Toucan does
 * (git.sr.ht/~frabcus/toucan, platform/snapshots/kit.ts): text antialiased
 * the same however the page was composited; a changed tile redrawn whole,
 * not in part; no tile painted before its images decode; and no
 * low-resolution tiles drawn first while scrolling.
 */
export const CHROME_ARGS = [
  "--disable-lcd-text",
  "--disable-font-subpixel-positioning",
  "--disable-partial-raster",
  "--disable-checker-imaging",
  "--disable-low-res-tiling",
];

/**
 * The same, but letters as wide as a phone draws them. Without subpixel
 * positioning, Linux's font hinting rounds each letter's width to a whole
 * pixel, which no phone does. Inter's stand-in (styles/tokens.css), a
 * local font resized, came out a few per cent off its true width, so a
 * story wrapped a line short of where it does in Inter.
 */
export const UNHINTED_CHROME_ARGS = [...CHROME_ARGS, "--font-render-hinting=none"];

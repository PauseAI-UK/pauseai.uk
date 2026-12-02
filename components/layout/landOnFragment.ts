/** What a visitor does that says they've taken over where the page is. */
const TAKING_OVER = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/**
 * Lands the page on the element its address names after `#` once the
 * page's fonts are in, as the browser does on loading the page. The
 * browser's own jump can come while the text is still in a font's
 * stand-in, which breaks some lines in other places: when the font
 * arrives, what's above can be a line shorter or longer, and the element
 * ends up under the header, or short of it. On a slow phone, now and then
 * the browser doesn't jump at all. A visitor who has scrolled, tapped or
 * pressed a key by then is left where they are. Returns what stops it.
 */
export function landOnFragment(): () => void {
  const id = location.hash.slice(1);
  // Found by its id, as the browser finds it: the anchor is anywhere on any page, beyond a ref's reach, and only scrolled to.
  // eslint-disable-next-line no-restricted-properties -- read to scroll to, never edited
  const target = id ? document.getElementById(id) : null;
  if (!target) return () => {};
  let stopped = false;
  const stop = () => {
    stopped = true;
    for (const event of TAKING_OVER) window.removeEventListener(event, stop);
  };
  for (const event of TAKING_OVER) window.addEventListener(event, stop, { passive: true });
  void document.fonts.ready.then(() => {
    if (stopped) return;
    stop();
    // To the top of the window, below the header, by the page's scroll-padding (styles/base.css).
    target.scrollIntoView({ block: "start" });
  });
  return stop;
}

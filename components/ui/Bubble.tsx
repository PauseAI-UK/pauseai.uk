"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import styles from "./Bubble.module.css";
import { bubbleTrigger } from "./bubble-trigger";

/** How far from the window's edges a bubble opening is scrolled to be. */
const SCROLL_MARGIN = 16;

/** Room kept above a bubble for its button, with nothing to keep in view: a staff button's height, and the gap. */
const BUTTON_ROOM = 56;

/** How long a mouse rests on a hover bubble's button before it opens, so passing over it doesn't. */
const HOVER_OPENS = 250;

/** How long a hover bubble stays open after the mouse leaves it and its button, to cross the gap between them. */
const HOVER_CLOSES = 300;

/**
 * Opens bubble `box` while a mouse rests on `button` or on it, and closes
 * it a moment after the mouse leaves both. A click on the button while
 * it's open that way keeps it open, as a click opens it for good; a touch
 * or a key works as on any bubble.
 */
function useHover(button: RefObject<HTMLButtonElement | null>, box: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    if (!on) return;
    const trigger = button.current!;
    const bubble = box.current!;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Whether it's open only while the mouse is over it, which a click turns into open for good.
    let byHover = false;
    const later = (then: () => void, wait: number) => {
      clearTimeout(timer);
      timer = setTimeout(then, wait);
    };
    const enter = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      if (bubble.matches(":popover-open")) return clearTimeout(timer);
      later(() => {
        bubble.showPopover();
        byHover = true;
      }, HOVER_OPENS);
    };
    const leave = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      if (!bubble.matches(":popover-open")) return clearTimeout(timer);
      if (byHover) later(() => bubble.hidePopover(), HOVER_CLOSES);
    };
    const click = (event: MouseEvent) => {
      if (!byHover) return;
      // The button would toggle it shut; the click keeps it open instead.
      event.preventDefault();
      clearTimeout(timer);
      byHover = false;
    };
    const toggled = (event: Event) => {
      if ((event as ToggleEvent).newState === "closed") byHover = false;
    };
    for (const element of [trigger, bubble]) {
      element.addEventListener("pointerenter", enter);
      element.addEventListener("pointerleave", leave);
    }
    trigger.addEventListener("click", click);
    bubble.addEventListener("toggle", toggled);
    return () => {
      clearTimeout(timer);
      for (const element of [trigger, bubble]) {
        element.removeEventListener("pointerenter", enter);
        element.removeEventListener("pointerleave", leave);
      }
      trigger.removeEventListener("click", click);
      bubble.removeEventListener("toggle", toggled);
    };
  }, [button, box, on]);
}

/**
 * A bubble that a button opens, for a form or a few words on the thing
 * beside it (docs/style-guide.md, "Staff pages"): a popover, so a click
 * elsewhere, or Escape, closes it. Where the browser can anchor it, it
 * hangs under its button, centred on it but kept inside the window's
 * margins, with a pointer always up to the button's middle; elsewhere it
 * sits in the middle of the window, with none. `className` is for its
 * width alone (--bubble-width), never its look, or to open it under
 * something else than its button (--bubble-under, an anchor's name), its
 * pointer still at the button's middle: a row that should stay in view.
 * Opening where there's no room under it, the page scrolls at once as far
 * as it needs to show it whole, but no further than keeps `keep` in view,
 * or room above it for its button. A page that ends before the bubble's
 * foot can be scrolled into view (a bubble opened from the last row of a
 * short list, on a phone) is made longer by what's missing for as long as
 * the bubble is open, as a bubble is over the page and adds nothing to its
 * length. `ref` is the bubble, to open it from a script.
 */
export function BubbleBox({
  id,
  className,
  ref,
  keep,
  children,
}: {
  id: string;
  className?: string;
  ref?: RefObject<HTMLElement | null>;
  keep?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const own = useRef<HTMLElement>(null);
  const box = ref ?? own;
  useEffect(() => {
    const bubble = box.current!;
    // Whether this bubble has lengthened the page, to scroll it into view.
    let lengthened = false;
    const shorten = () => {
      if (lengthened) document.body.style.paddingBottom = "";
      lengthened = false;
    };
    const toggled = (event: Event) => {
      if ((event as ToggleEvent).newState !== "open") return shorten();
      const top = keep?.current
        ? keep.current.getBoundingClientRect().top
        : bubble.getBoundingClientRect().top - BUTTON_ROOM;
      const below = bubble.getBoundingClientRect().bottom + SCROLL_MARGIN - window.innerHeight;
      if (below <= 0) return;
      // Room to scroll to its foot, even where the page stops short of it to keep `keep` in view.
      const left = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      if (below > left) {
        document.body.style.paddingBottom = `${below - left}px`;
        lengthened = true;
      }
      // At once, not smoothly as a link within the page scrolls (styles/base.css): what's in the bubble is
      // there to be pressed, and a press made while the page still glides lands where the button was.
      window.scrollBy({ top: Math.min(below, top - SCROLL_MARGIN), behavior: "instant" });
    };
    bubble.addEventListener("toggle", toggled);
    return () => {
      bubble.removeEventListener("toggle", toggled);
      shorten();
    };
  }, [box, keep]);
  return (
    <div
      ref={box as RefObject<HTMLDivElement>}
      id={id}
      popover="auto"
      className={[styles.bubble, className].filter(Boolean).join(" ")}
      style={{ "--bubble-anchor": `--${id}` } as CSSProperties}
    >
      <span className={styles.pointer} aria-hidden="true" />
      {children}
    </div>
  );
}

/**
 * A button that opens a bubble (BubbleBox) under it, holding `children`;
 * `above` it, for a button at the foot of the window, such as in a bar
 * held there. `trigger` is the button's class, for how it looks, and
 * `name` its accessible name, where its label is only a glyph. With
 * `hover`, a mouse resting on the button opens it too, for a few words
 * worth a glance, and it closes when the mouse leaves (useHover).
 */
export default function Bubble({
  id,
  label,
  trigger,
  name,
  className,
  above = false,
  hover = false,
  children,
}: {
  id: string;
  label: ReactNode;
  trigger?: string;
  name?: string;
  className?: string;
  above?: boolean;
  hover?: boolean;
  children: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLElement>(null);
  useHover(button, box, hover);
  return (
    <>
      <button ref={button} type="button" className={trigger} aria-label={name} {...bubbleTrigger(id)}>
        {label}
      </button>
      <BubbleBox
        id={id}
        className={[className, above && styles.above].filter(Boolean).join(" ")}
        ref={box}
        keep={button}
      >
        {children}
      </BubbleBox>
    </>
  );
}

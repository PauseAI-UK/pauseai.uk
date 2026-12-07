"use client";

import {
  cloneElement,
  use,
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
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
 * it a moment after the mouse leaves both. Only a mouse that moves onto the
 * button opens it, not a button that comes to lie under a still one, as when
 * a page loads under where the last was clicked. A click on the button while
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
    // Whether a mouse moving on the button has set it to open.
    let opening = false;
    const later = (then: () => void, wait: number) => {
      clearTimeout(timer);
      timer = setTimeout(then, wait);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      if (bubble.matches(":popover-open")) return clearTimeout(timer);
      if (opening) return;
      opening = true;
      later(() => {
        opening = false;
        bubble.showPopover();
        byHover = true;
      }, HOVER_OPENS);
    };
    // Back on the bubble, open, it stays.
    const enter = (event: PointerEvent) => {
      if (event.pointerType === "mouse") clearTimeout(timer);
    };
    const leave = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      opening = false;
      if (!bubble.matches(":popover-open")) return clearTimeout(timer);
      if (byHover) later(() => bubble.hidePopover(), HOVER_CLOSES);
    };
    const click = (event: MouseEvent) => {
      // A click opens it for good, so a hover still waiting to open it can't make it open by hover after.
      clearTimeout(timer);
      opening = false;
      if (!byHover) return;
      // The button would toggle it shut; the click keeps it open instead.
      event.preventDefault();
      byHover = false;
    };
    const toggled = (event: Event) => {
      if ((event as ToggleEvent).newState === "closed") byHover = false;
    };
    trigger.addEventListener("pointermove", move);
    bubble.addEventListener("pointerenter", enter);
    for (const element of [trigger, bubble]) element.addEventListener("pointerleave", leave);
    trigger.addEventListener("click", click);
    bubble.addEventListener("toggle", toggled);
    return () => {
      clearTimeout(timer);
      trigger.removeEventListener("pointermove", move);
      bubble.removeEventListener("pointerenter", enter);
      for (const element of [trigger, bubble]) element.removeEventListener("pointerleave", leave);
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

/** The tag React gives an element it's still waiting for: one a server's page sends whose code hasn't come yet. */
const LAZY = Symbol.for("react.lazy");

/** A child as React gives it, or one still coming from the server: a lazy one, whose payload is its promise. */
type Child = ReactElement<{ ref?: Ref<HTMLElement>; style?: CSSProperties }>;
type Coming = { $$typeof: symbol; _payload: PromiseLike<Child> };

/**
 * `child` itself: a server's page can send an element it renders before
 * the element's own code has come, as a lazy one, with no props to read
 * till then; React's `use` waits for it, as rendering it would.
 */
function useArrived(child: Child | Coming): Child {
  return (child as Coming).$$typeof === LAZY ? use((child as Coming)._payload) : (child as Child);
}

/** Never anything to hear of: the page's foot is there from the start, once in the browser. */
const never = () => () => {};

/**
 * A few words on its one element, `children`, such as an icon's button,
 * words cut short in a link, or a mark that says more than its words: in
 * a small bubble pointing to it, which shows once a mouse moved over it
 * rests there (HOVER_OPENS), while the keyboard's focus is on it or in it, or, for a
 * `plain` one, a mark that isn't a button or a link, once it's tapped; and
 * goes when the mouse or the focus leaves, at a press anywhere, or at
 * Escape. The element is described by the words for a screen reader, and a
 * plain one is given the focus, so a keyboard reaches the words too.
 * They're no name: an icon's button still needs its aria-label. The element
 * is given a ref, so it must take one and have none of its own; the bubble
 * is at the foot of the page, so nothing is added beside the element.
 * `cut` is for words cut short with "…" by their CSS, which the tip repeats
 * whole: it shows only while they're cut, the element itself's (true) or
 * those of the element in it that `cut` selects.
 */
export function Tip({
  words,
  plain = false,
  cut,
  children,
}: {
  words: ReactNode;
  plain?: boolean;
  cut?: true | string;
  children: Child;
}) {
  const child = useArrived(children);
  const id = `tip-${useId().replace(/[^\w-]/g, "")}`;
  const on = useRef<HTMLElement>(null);
  const box = useRef<HTMLSpanElement>(null);
  const page = useSyncExternalStore(
    never,
    () => document.body,
    () => null,
  );
  useEffect(() => {
    const target = on.current!;
    // At the foot of the page by the time anything shows it, as it's there once the page is in the browser;
    // gone, though, as its element loses the focus by going too.
    const tip = () => box.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Whether the words `cut` names are wider than their room, so "…" stands for some of them.
    const isCut = () => {
      const words = cut === true ? target : target.querySelector(cut!)!;
      return words.scrollWidth > words.clientWidth;
    };
    const show = () => {
      clearTimeout(timer);
      timer = undefined;
      if (cut && !isCut()) return;
      if (!tip()!.matches(":popover-open")) tip()!.showPopover();
    };
    const hide = () => {
      clearTimeout(timer);
      timer = undefined;
      if (tip()?.matches(":popover-open")) tip()!.hidePopover();
    };
    // A mouse moving over it, not one it came under as the page changed, which sends no move: a tip that
    // opened under a resting mouse would show in whatever's taken of the page next.
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || timer !== undefined || tip()!.matches(":popover-open")) return;
      timer = setTimeout(show, HOVER_OPENS);
    };
    const leave = (event: PointerEvent) => {
      if (event.pointerType === "mouse") hide();
    };
    const tap = (event: PointerEvent) => {
      if (plain && event.pointerType !== "mouse") show();
    };
    const focused = () => {
      if (target.matches(":focus-visible, :has(:focus-visible)")) show();
    };
    const pressed = (event: PointerEvent) => {
      if (event.pointerType === "mouse" || !target.contains(event.target as Node)) hide();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerleave", leave);
    target.addEventListener("pointerup", tap);
    target.addEventListener("focusin", focused);
    target.addEventListener("focusout", hide);
    document.addEventListener("pointerdown", pressed);
    document.addEventListener("keydown", key);
    return () => {
      clearTimeout(timer);
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerleave", leave);
      target.removeEventListener("pointerup", tap);
      target.removeEventListener("focusin", focused);
      target.removeEventListener("focusout", hide);
      document.removeEventListener("pointerdown", pressed);
      document.removeEventListener("keydown", key);
    };
  }, [plain, cut]);
  // Its own anchor's name too, for an element a menu of its own already points to.
  const named = (child.props.style as { anchorName?: string } | undefined)?.anchorName;
  return (
    <>
      {cloneElement(child, {
        ref: on,
        "aria-describedby": id,
        ...(plain && { tabIndex: 0 }),
        style: { ...child.props.style, anchorName: named ? `${named}, --${id}` : `--${id}` } as CSSProperties,
      } as Partial<typeof child.props>)}
      {page &&
        createPortal(
          <span
            ref={box}
            id={id}
            popover="manual"
            role="tooltip"
            className={`${styles.bubble} ${styles.tip}`}
            style={{ "--bubble-anchor": `--${id}` } as CSSProperties}
          >
            <span className={styles.pointer} aria-hidden="true" />
            {words}
          </span>,
          page,
        )}
    </>
  );
}

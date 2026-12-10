import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { localGroups } from "@/lib/content/pauseai-uk/local-groups";
import { people } from "@/lib/content/pauseai-uk/people";
import HeroMarqueeEffects from "./HeroMarqueeEffects";
import LocalGroupsMap from "./LocalGroupsMap";
import OnboardingFormEmbed from "./OnboardingFormEmbed";
import PeopleCarousel from "./PeopleCarousel";

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  await page.viewport(414, 896);
});

const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** A marquee like the home page's: a track holding one copy of its items. */
function Marquee({ src = PIXEL, withCopy = true }: { src?: string; withCopy?: boolean }) {
  return (
    <div data-marquee-track="hero" data-testid="track">
      {withCopy && (
        <div data-marquee-copy="" style={{ display: "inline-block", width: 300 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a plain image, as next/image renders */}
          <img src={src} alt="" width={300} height={10} />
        </div>
      )}
    </div>
  );
}

describe("HeroMarqueeEffects", () => {
  it("sets each track's scroll distance to one copy's width", async () => {
    await render(
      <>
        <Marquee />
        <HeroMarqueeEffects />
      </>,
    );
    const track = page.getByTestId("track").element() as HTMLElement;
    await expect.poll(() => track.style.getPropertyValue("--copy-shift")).toBe("-300px");
  });

  it("fetches the hero's later photos once the page has loaded, and no other lazy image", async () => {
    /* eslint-disable @next/next/no-img-element -- plain images, as the hero's are */
    const hero = (
      <>
        <div data-marquee-track="hero">
          <img src={PIXEL} alt="" loading="lazy" data-testid="later" />
        </div>
        <img src={PIXEL} alt="" loading="lazy" data-testid="elsewhere" />
        <HeroMarqueeEffects />
      </>
    );
    /* eslint-enable @next/next/no-img-element */
    const loading = (testId: string) => (page.getByTestId(testId).element() as HTMLImageElement).loading;

    const readyState = vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    const { unmount } = await render(hero);
    expect(loading("later")).toBe("lazy");
    window.dispatchEvent(new Event("load"));
    expect(loading("later")).toBe("eager");
    expect(loading("elsewhere")).toBe("lazy");
    await unmount();

    // Opened from another page, the page has loaded already.
    readyState.mockReturnValue("complete");
    await render(hero);
    expect(loading("later")).toBe("eager");
    expect(loading("elsewhere")).toBe("lazy");
  });

  it("measures a track again once a slow photo loads, or fails, and ignores tracks without a copy", async () => {
    await render(
      <>
        <Marquee src="/images/pauseai-uk/logos/Pause-Symbol.svg?slow" />
        <Marquee src="/no-such-image.png" />
        <Marquee withCopy={false} />
        <HeroMarqueeEffects />
      </>,
    );
    const tracks = [...document.querySelectorAll<HTMLElement>("[data-marquee-track]")];
    await expect
      .poll(() => tracks.map((track) => track.style.getPropertyValue("--copy-shift") !== ""))
      .toEqual([true, true, false]);
  });

  it("falls back to window resizes without ResizeObserver, and to no font wait without document.fonts", async () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const fonts = Object.getOwnPropertyDescriptor(Document.prototype, "fonts")!;
    Object.defineProperty(document, "fonts", { configurable: true, value: undefined });
    try {
      const { unmount } = await render(
        <>
          <Marquee />
          <HeroMarqueeEffects />
        </>,
      );
      const track = page.getByTestId("track").element() as HTMLElement;
      track.style.removeProperty("--copy-shift");
      window.dispatchEvent(new Event("resize"));
      expect(track.style.getPropertyValue("--copy-shift")).toBe("-300px");
      await unmount();
    } finally {
      Object.defineProperty(document, "fonts", fonts);
      delete (document as unknown as Record<string, unknown>).fonts;
    }
  });

  it("fades each hero photo in as it loads, once however often the page is opened, and no other image", async () => {
    const animate = vi.spyOn(Element.prototype, "animate");
    await render(
      <>
        <Marquee />
        {/* eslint-disable-next-line @next/next/no-img-element -- an image outside the hero */}
        <img src={PIXEL} alt="" data-testid="elsewhere" />
        <HeroMarqueeEffects />
        <HeroMarqueeEffects />
      </>,
    );
    const photo = page.getByTestId("track").element().querySelector("img")!;
    const elsewhere = page.getByTestId("elsewhere").element() as HTMLImageElement;
    const loaded = (img: HTMLImageElement) =>
      new Promise((resolve) => img.addEventListener("load", resolve, { once: true }));
    animate.mockClear();
    const both = Promise.all([loaded(photo), loaded(elsewhere)]);
    photo.src = "/images/pauseai-uk/logos/Pause-Symbol.svg?fade";
    elsewhere.src = "/images/pauseai-uk/logos/Pause-Symbol.svg?elsewhere";
    await both;
    expect(animate.mock.contexts).toEqual([photo]);
    expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: "ease-out" });
  });

  it("leaves a zero-width copy alone", async () => {
    await render(
      <>
        <div data-marquee-track="hero" data-testid="empty">
          <div data-marquee-copy="" style={{ width: 0 }} />
        </div>
        <HeroMarqueeEffects />
      </>,
    );
    expect((page.getByTestId("empty").element() as HTMLElement).style.getPropertyValue("--copy-shift")).toBe("");
  });
});

describe("OnboardingFormEmbed", () => {
  const ORIGIN = "https://pauseai.info";
  const post = (data: unknown, origin = ORIGIN) => window.dispatchEvent(new MessageEvent("message", { data, origin }));

  /**
   * Renders the embed without letting the iframe load the real form: the
   * address it's given is kept in `data-src`, which the iframe's `src` and
   * `getAttribute("src")` read, as the component checks it before fetching.
   */
  async function renderEmbed() {
    const srcs: string[] = [];
    vi.spyOn(HTMLIFrameElement.prototype, "src", "set").mockImplementation(function (
      this: HTMLIFrameElement,
      v: string,
    ) {
      srcs.push(v);
      this.dataset.src = v;
    });
    vi.spyOn(HTMLIFrameElement.prototype, "src", "get").mockImplementation(function (this: HTMLIFrameElement) {
      return this.dataset.src ?? "";
    });
    const getAttribute = Element.prototype.getAttribute;
    vi.spyOn(HTMLIFrameElement.prototype, "getAttribute").mockImplementation(function (
      this: HTMLIFrameElement,
      name: string,
    ) {
      return name === "src" ? (this.dataset.src ?? null) : getAttribute.call(this, name);
    });
    const screen = await render(<OnboardingFormEmbed />);
    const iframe = screen.container.querySelector("iframe")!;
    return { ...screen, iframe, srcs };
  }

  /**
   * Makes the page one that hasn't finished loading, with the form far from
   * the window. Returns each IntersectionObserver made, with what it's
   * watching, to say the form has come near.
   */
  function stillLoading() {
    vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    const observers: { callback: IntersectionObserverCallback; margin?: string; watching: Element[] }[] = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        watching: Element[] = [];
        constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
          observers.push({ callback, margin: options?.rootMargin, watching: this.watching });
        }
        observe(element: Element) {
          this.watching.push(element);
        }
        disconnect() {
          this.watching.length = 0;
        }
      },
    );
    return observers;
  }

  it("points the iframe at the form only once listening, and shows a skeleton until it reports in", async () => {
    // The iframe is attached with no src, so src is only set by the effect.
    const { container, iframe, srcs } = await renderEmbed();
    expect(srcs).toEqual(["https://pauseai.info/embed/onboarding-form/?country=United+Kingdom&bg=FDF8F3"]);
    // Never the real attribute, which would load the real form: its load, whenever the network allows, would
    // change what the tests below see.
    expect(iframe.hasAttribute("src")).toBe(false);
    expect(container.querySelector('[data-testid="onboarding-skeleton"]')).not.toBeNull();
    post({ height: 900 });
    await expect.poll(() => container.querySelector('[data-testid="onboarding-skeleton"]')).toBeNull();
    expect(container.querySelector("iframe")!.getAttribute("height")).toBe("900");
  });

  it("waits for the page to finish loading before fetching the form, and only then for the form", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    stillLoading();
    const { container, srcs } = await renderEmbed();
    await vi.advanceTimersByTimeAsync(8000);
    expect(srcs).toEqual([]);
    expect(container.querySelector("[role=status]")).toBeNull();

    window.dispatchEvent(new Event("load"));
    expect(srcs).toHaveLength(1);
    // A second load event, or the form coming near, doesn't fetch it again.
    window.dispatchEvent(new Event("load"));
    expect(srcs).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(8000);
    // The browser really fetches the form, and whether its load event has
    // come yet decides the words before the link, so this looks for the link
    // alone. "offers a link if the form never reports in" checks each wording.
    await expect.poll(() => container.querySelector("[role=status]")?.textContent).toContain("Open it in a new tab");
  });

  it("fetches the form before the page has loaded once the reader is nearly at it", async () => {
    const observers = stillLoading();
    const { iframe, srcs, unmount } = await renderEmbed();
    const [near] = observers;
    expect(near.margin).toBe("1500px 0px");
    expect(near.watching).toEqual([iframe]);
    const report = (isIntersecting: boolean) =>
      near.callback([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver);

    report(false);
    expect(srcs).toEqual([]);
    report(true);
    expect(srcs).toHaveLength(1);
    expect(near.watching).toEqual([]);
    // The page finishing its load afterwards doesn't fetch it again.
    window.dispatchEvent(new Event("load"));
    expect(srcs).toHaveLength(1);
    await unmount();
  });

  it("waits for the page to load before fetching the form in a browser with IntersectionObserver turned off", async () => {
    vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    vi.stubGlobal("IntersectionObserver", undefined);
    const { srcs, unmount } = await renderEmbed();
    expect(srcs).toEqual([]);
    window.dispatchEvent(new Event("load"));
    expect(srcs).toHaveLength(1);
    await unmount();
  });

  it("ignores messages from other sites and messages without a height", async () => {
    const { container } = await renderEmbed();
    post({ height: 10 }, "https://evil.example");
    post({ something: "else" });
    post(null);
    expect(container.querySelector('[data-testid="onboarding-skeleton"]')).not.toBeNull();
    expect(container.querySelector("iframe")!.getAttribute("height")).toBe("1483");
  });

  it("tells Google Tag Manager about a signup", async () => {
    await renderEmbed();
    const w = window as typeof window & { dataLayer?: unknown[] };
    delete w.dataLayer;
    post({ event: "onboarding_signup_complete" });
    expect(w.dataLayer).toEqual([{ event: "onboarding_signup_complete" }]);
    post({ event: "onboarding_signup_complete" });
    expect(w.dataLayer).toHaveLength(2);
  });

  it("offers a link if the form never reports in, saying whether it loaded at all", async () => {
    // Only timeouts are faked, so React can still render between steps.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const { container, iframe } = await renderEmbed();
    await vi.advanceTimersByTimeAsync(8000);
    await frame();
    const fallback = () => container.querySelector("[role=status]")?.textContent;
    expect(fallback()).toBe("Form didn't load. Open it in a new tab.");
    iframe.dispatchEvent(new Event("load"));
    await frame();
    expect(fallback()).toBe("Form is taking a while to load. Open it in a new tab.");
    expect(container.querySelector('[data-testid="onboarding-skeleton"]')).toBeNull();
  });

  it("doesn't offer the link when the form reported in", async () => {
    vi.useFakeTimers();
    const { container } = await renderEmbed();
    post({ height: 900 });
    await vi.advanceTimersByTimeAsync(8000);
    expect(container.querySelector("[role=status]")).toBeNull();
  });

  it("scrolls back to the top of a shorter step, but only after the reader used the form", async () => {
    vi.useFakeTimers();
    const { container, iframe } = await renderEmbed();
    const scroll = vi.spyOn(iframe, "scrollIntoView").mockImplementation(() => {});
    vi.spyOn(iframe, "getBoundingClientRect").mockReturnValue(new DOMRect(0, -200, 300, 1000));

    post({ height: 1400 });
    await vi.advanceTimersByTimeAsync(500);
    // Shrinking before anyone used the form is a reflow: no scroll.
    post({ height: 1300 });
    expect(scroll).not.toHaveBeenCalled();
    // Untouched, it holds the form's first-step height.
    expect(getComputedStyle(container.firstElementChild!).minHeight).not.toBe("0px");

    // Focus moving into the iframe means the reader is using the form.
    iframe.focus();
    window.dispatchEvent(new Event("blur"));
    await vi.advanceTimersByTimeAsync(0);
    expect(getComputedStyle(container.firstElementChild!).minHeight).toBe("0px");
    post({ height: 1200 });
    expect(scroll).toHaveBeenCalledWith({ block: "start" });

    // Growing, or a shrink while the top is on screen, doesn't scroll.
    scroll.mockClear();
    post({ height: 1250 });
    vi.spyOn(iframe, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 300, 1000));
    post({ height: 1100 });
    expect(scroll).not.toHaveBeenCalled();
  });

  it("only counts a blur as using the form when focus went into it", async () => {
    vi.useFakeTimers();
    const { container } = await renderEmbed();
    window.dispatchEvent(new Event("blur"));
    await vi.advanceTimersByTimeAsync(0);
    expect(getComputedStyle(container.firstElementChild!).minHeight).not.toBe("0px");
  });

  it("doesn't set the src again if the iframe already has one", async () => {
    vi.spyOn(HTMLIFrameElement.prototype, "getAttribute").mockReturnValue("about:blank");
    const set = vi.spyOn(HTMLIFrameElement.prototype, "src", "set").mockImplementation(() => {});
    await render(<OnboardingFormEmbed />);
    expect(set).not.toHaveBeenCalled();
  });
});

// The map is an image of the UK; the connectors are drawn in a decorative svg
// beside it. Each pin repeats its card's link inside the map, and each card is
// a link headed by its group's name.
const MAP = 'svg[role="img"]';
const OUTLINE = `${MAP} path`;
const PIN = `${MAP} a`;
const ACTIVE_PIN = `${PIN}[data-active]`;
const CONNECTOR = 'svg[aria-hidden="true"] path';
const ACTIVE_CONNECTOR = `${CONNECTOR}[data-active]`;
const CARD = "a:has(h3)";

describe("LocalGroupsMap", () => {
  it("shows the cards alone on a narrow screen, without fetching the map", async () => {
    const fetchSpy = vi.spyOn(window, "fetch");
    const { container } = await render(<LocalGroupsMap />);
    for (const group of localGroups)
      await expect
        .element(page.getByRole("link", { name: new RegExp(group.name) }).first())
        .toHaveAttribute("href", group.href);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(container.querySelector(MAP)).toBeNull();
    // Each card's photo comes from the image service at the card's size, not as the file itself.
    const photos = [...container.querySelectorAll<HTMLElement>(`${CARD} [style*="background-image"]`)];
    expect(photos.map((photo) => photo.style.backgroundImage)).toEqual(
      localGroups.map((group) => `url("/_next/image?url=${encodeURIComponent(group.imageSrc)}&w=828&q=75")`),
    );
  });

  it("draws the UK map with a pin and connector per group on a wide screen, highlighting on hover", async () => {
    await page.viewport(1280, 900);
    const { container } = await render(<LocalGroupsMap />);
    await expect.poll(() => container.querySelectorAll(PIN).length).toBe(localGroups.length);
    await expect.poll(() => container.querySelectorAll(CONNECTOR).length).toBe(localGroups.length);
    const card = page.getByRole("link", { name: new RegExp(localGroups[0].name) });
    await card.hover();
    await expect.poll(() => container.querySelector(ACTIVE_CONNECTOR)).not.toBeNull();
    await expect.poll(() => container.querySelector(ACTIVE_PIN)).not.toBeNull();
    // Leaving one card doesn't clear another's highlight.
    await page.getByRole("link", { name: new RegExp(localGroups[1].name) }).hover();
    await expect.poll(() => container.querySelectorAll(ACTIVE_CONNECTOR).length).toBe(1);
    await userEvent.unhover(page.getByRole("link", { name: new RegExp(localGroups[1].name) }));
    await expect.poll(() => container.querySelector(ACTIVE_CONNECTOR)).toBeNull();
    // Pins highlight their group too.
    const pin = container.querySelector(PIN) as SVGElement;
    pin.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    await expect.poll(() => container.querySelector(ACTIVE_PIN)).not.toBeNull();
    pin.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
    await expect.poll(() => container.querySelector(ACTIVE_PIN)).toBeNull();
    // Connectors follow a window resize.
    window.dispatchEvent(new Event("resize"));
  });

  it("draws nothing from a map that arrives after it's gone", async () => {
    await page.viewport(1280, 900);
    let arrive: (() => void) | undefined;
    const real = window.fetch.bind(window);
    vi.spyOn(window, "fetch").mockImplementation(
      (input, init) => new Promise((resolve) => (arrive = () => resolve(real(input, init)))),
    );
    const { container, unmount } = await render(<LocalGroupsMap />);
    await expect.poll(() => arrive).toBeDefined();
    await unmount();
    const drawn = vi.spyOn(console, "error");
    arrive!();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(container.querySelector(PIN)).toBeNull();
    expect(drawn).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("stacks each side's cards in their own column, none overlapping, with the map as tall as the longer one", async () => {
    await page.viewport(1280, 900);
    const { container } = await render(<LocalGroupsMap />);
    await expect.poll(() => container.querySelectorAll(PIN).length).toBe(localGroups.length);
    const boxes = [...container.querySelectorAll(CARD)].map((card) => card.getBoundingClientRect());
    for (const [i, box] of boxes.entries()) {
      for (const other of boxes.slice(i + 1)) {
        const apart = box.right <= other.left || other.right <= box.left;
        const stacked = box.bottom <= other.top || other.bottom <= box.top;
        expect(apart || stacked, `${localGroups[i].name} overlaps another card`).toBe(true);
      }
    }
    // The cards of one side share a column, in the list's order from the top.
    for (const side of ["left", "right"] as const) {
      const column = boxes.filter((_, i) => localGroups[i].side === side);
      expect(new Set(column.map((box) => Math.round(box.left))).size, side).toBe(1);
      expect(column.map((box) => box.top)).toEqual([...column.map((box) => box.top)].sort((a, b) => a - b));
    }
    const map = container.querySelector(MAP)!.parentElement!;
    expect(getComputedStyle(map).gridRowEnd).toBe(
      `span ${Math.max(...["left", "right"].map((side) => localGroups.filter((group) => group.side === side).length))}`,
    );
  });

  it("renders the cards alone on the server, and adds the map once hydrated on a wide screen", async () => {
    await page.viewport(1280, 900);
    const host = document.createElement("div");
    host.innerHTML = renderToString(<LocalGroupsMap />);
    document.body.append(host);
    expect(host.querySelectorAll(CARD)).toHaveLength(localGroups.length);
    expect(host.querySelector(MAP)).toBeNull();
    const root = await act(async () => hydrateRoot(host, <LocalGroupsMap />));
    await expect.poll(() => host.querySelectorAll(PIN).length).toBe(localGroups.length);
    await act(async () => root.unmount());
    host.remove();
  });

  it("only clears the highlight of the group being left", async () => {
    await page.viewport(1280, 900);
    const { container } = await render(<LocalGroupsMap />);
    await expect.poll(() => container.querySelectorAll(PIN).length).toBe(localGroups.length);
    for (const selector of [CARD, PIN]) {
      const [first, second] = container.querySelectorAll(selector);
      first.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }));
      await expect.poll(() => container.querySelectorAll(ACTIVE_PIN).length).toBe(1);
      // A stray leave from another group, say as the pointer crosses it, keeps the first highlighted.
      second.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: first }));
      await new Promise((r) => requestAnimationFrame(r));
      expect(container.querySelectorAll(ACTIVE_PIN)).toHaveLength(1);
      first.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
      await expect.poll(() => container.querySelector(ACTIVE_PIN)).toBeNull();
    }
  });

  it("skips groups whose pin has gone when a resize arrives as the map is dropped", async () => {
    await page.viewport(1280, 900);
    // Keep hold of the resize callback, to call it after the map has gone.
    const callbacks: ResizeObserverCallback[] = [];
    const Real = window.ResizeObserver;
    vi.stubGlobal(
      "ResizeObserver",
      class extends Real {
        constructor(cb: ResizeObserverCallback) {
          super(cb);
          callbacks.push(cb);
        }
      },
    );
    const { container } = await render(<LocalGroupsMap />);
    await expect.poll(() => container.querySelectorAll(CONNECTOR).length).toBe(localGroups.length);
    await page.viewport(800, 900);
    await expect.poll(() => container.querySelector(MAP)).toBeNull();
    await act(async () => callbacks.at(-1)!([], {} as ResizeObserver));
    expect(container.querySelectorAll(CONNECTOR)).toHaveLength(0);
  });

  it("takes a resize that arrives after it has unmounted in its stride", async () => {
    await page.viewport(1280, 900);
    // Keep hold of the resize callback, to call it once the map has gone, as
    // a resize queued while navigating away (or a hot reload) can.
    const callbacks: ResizeObserverCallback[] = [];
    const Real = window.ResizeObserver;
    vi.stubGlobal(
      "ResizeObserver",
      class extends Real {
        constructor(cb: ResizeObserverCallback) {
          super(cb);
          callbacks.push(cb);
        }
      },
    );
    const { container, unmount } = await render(<LocalGroupsMap />);
    await expect.poll(() => container.querySelectorAll(CONNECTOR).length).toBe(localGroups.length);
    await unmount();
    expect(() => callbacks.at(-1)!([], {} as ResizeObserver)).not.toThrow();
  });

  it("drops the map when the screen narrows, and keeps the cards if the map can't load", async () => {
    await page.viewport(1280, 900);
    vi.spyOn(window, "fetch").mockRejectedValue(new Error("offline"));
    const { container } = await render(<LocalGroupsMap />);
    await page.viewport(800, 900);
    await expect.poll(() => container.querySelector(MAP)).toBeNull();
    expect(container.querySelectorAll(CARD)).toHaveLength(localGroups.length);
  });

  it("doesn't use a map that arrives after it has gone", async () => {
    await page.viewport(1280, 900);
    let resolve: (r: Response) => void = () => {};
    vi.spyOn(window, "fetch").mockReturnValue(new Promise((r) => (resolve = r)));
    const { unmount } = await render(<LocalGroupsMap />);
    await unmount();
    resolve(new Response(JSON.stringify({ type: "Topology", objects: {}, arcs: [] })));
  });

  it("skips map features with no shape", async () => {
    await page.viewport(1280, 900);
    const topology = {
      type: "Topology",
      arcs: [
        [
          [0, 0],
          [1, 1],
        ],
      ],
      objects: { uk: { type: "GeometryCollection", geometries: [{ type: null }, { type: "LineString", arcs: [0] }] } },
    };
    vi.spyOn(window, "fetch").mockResolvedValue(new Response(JSON.stringify(topology)));
    const { container } = await render(<LocalGroupsMap />);
    await expect.poll(() => container.querySelectorAll(OUTLINE).length).toBe(2);
    expect(container.querySelectorAll(OUTLINE)[0].getAttribute("d")).toBeNull();
  });
});

/** The carousel's scrolling track: the row the story cards sit in, before the arrows. */
const trackOf = (container: HTMLElement) => container.firstElementChild!.firstElementChild as HTMLElement;

/** A track being dragged shows the grabbing hand. */
const isDragging = (track: HTMLElement) => getComputedStyle(track).cursor === "grabbing";

describe("PeopleCarousel", () => {
  const few = people.slice(0, 6);

  it("scrolls a card at a time with the arrow buttons", async () => {
    const { container } = await render(<PeopleCarousel people={few} />);
    const track = trackOf(container);
    const scroll = vi.spyOn(track, "scrollBy");
    // The arrows are hidden by CSS at this narrow test width, so click them directly.
    (page.getByRole("button", { name: "Next story", includeHidden: true }).element() as HTMLElement).click();
    const step = container.querySelector("article")!.getBoundingClientRect().width + 24;
    expect(scroll).toHaveBeenLastCalledWith({ left: step, behavior: "smooth" });
    (page.getByRole("button", { name: "Previous story", includeHidden: true }).element() as HTMLElement).click();
    expect(scroll).toHaveBeenLastCalledWith({ left: -step, behavior: "smooth" });
  });

  it("scrolls by the track's width when it has no cards", async () => {
    const { container } = await render(<PeopleCarousel people={[]} />);
    const track = trackOf(container);
    const scroll = vi.spyOn(track, "scrollBy");
    (page.getByRole("button", { name: "Next story", includeHidden: true }).element() as HTMLElement).click();
    expect(scroll).toHaveBeenCalledWith({ left: track.clientWidth, behavior: "smooth" });
  });

  it("drags with the mouse, without the drag also clicking what it ends on", async () => {
    const { container } = await render(<PeopleCarousel people={few} />);
    const track = trackOf(container);
    vi.spyOn(track, "setPointerCapture").mockImplementation(() => {});
    vi.spyOn(track, "hasPointerCapture").mockReturnValue(true);
    const release = vi.spyOn(track, "releasePointerCapture").mockImplementation(() => {});
    const clicked = vi.fn();
    track.addEventListener("click", clicked);
    const pointer = (type: string, x: number, extra: PointerEventInit = {}) =>
      track.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerType: "mouse",
          button: 0,
          clientX: x,
          pointerId: 1,
          ...extra,
        }),
      );

    // A drag scrolls and swallows the click that follows.
    pointer("pointerdown", 200);
    pointer("pointermove", 198);
    expect(isDragging(track)).toBe(false);
    pointer("pointermove", 100);
    await expect.poll(() => isDragging(track)).toBe(true);
    pointer("pointerup", 100);
    track.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(clicked).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalled();

    // A plain click still gets through.
    pointer("pointerdown", 100);
    pointer("pointerup", 100);
    track.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(clicked).toHaveBeenCalledTimes(1);

    // A drag that leaves the track doesn't swallow the next real click.
    pointer("pointerdown", 200);
    pointer("pointermove", 50);
    // React's onPointerLeave comes from pointerout, with the pointer going outside the track.
    pointer("pointerout", 50, { relatedTarget: document.body });
    track.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(clicked).toHaveBeenCalledTimes(2);
  });

  it("leaves touch, pen and right-clicks to the browser", async () => {
    const { container } = await render(<PeopleCarousel people={few} />);
    const track = trackOf(container);
    const capture = vi.spyOn(track, "setPointerCapture");
    vi.spyOn(track, "hasPointerCapture").mockReturnValue(false);
    track.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", button: 0 }));
    track.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse", button: 2 }));
    track.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse", clientX: 10 }));
    track.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerType: "mouse" }));
    expect(capture).not.toHaveBeenCalled();
  });

  it("gives focus back to a link pressed to start a drag", async () => {
    const { container } = await render(<PeopleCarousel people={few} />);
    const track = trackOf(container);
    vi.spyOn(track, "setPointerCapture").mockImplementation(() => {});
    const button = container.querySelector("article button, article a") as HTMLElement | null;
    const target = button ?? track;
    target.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        pointerType: "mouse",
        button: 0,
        pointerId: 2,
      }),
    );
    if (button) expect(document.activeElement).toBe(button);
  });
});

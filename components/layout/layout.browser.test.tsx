import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { affinityGroups, groupNamed, groups } from "@/lib/content/pauseai-uk/groups";
import { localGroups } from "@/lib/content/pauseai-uk/local-groups";
import { site } from "@/lib/content/pauseai-uk/site";
import { navigation } from "@/tests/browser/navigation";
import CookieConsent, { cookieDomains, CookieSettingsLink } from "./CookieConsent";
import Footer from "./Footer";
import FooterYear from "./FooterYear";
import JsonLd from "./JsonLd";
import Nav from "./Nav";
import NoAnalytics from "./NoAnalytics";

type GaWindow = typeof window & {
  __gaLoaded?: boolean;
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};
const w = window as GaWindow;

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await page.viewport(414, 896);
});

describe("Footer, FooterYear, JsonLd and NoAnalytics", () => {
  it("fills in this year, if there is a place for it", async () => {
    await render(
      <>
        <Footer />
        <FooterYear />
      </>,
    );
    await expect.element(page.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", site.social.instagram);
    expect(document.getElementById("year")?.textContent).toBe(String(new Date().getFullYear()));
    // The footer's logo, at the foot of the page, waits until it's near.
    expect(document.querySelector("footer img")?.getAttribute("loading")).toBe("lazy");
  });

  it("does nothing on a page without a year", async () => {
    await render(<FooterYear />);
    expect(document.getElementById("year")).toBeNull();
  });

  it("writes structured data, escaping anything that could close the tag", async () => {
    const { container } = await render(<JsonLd data={{ name: "</script><b>" }} />);
    const script = container.querySelector('script[type="application/ld+json"]')!;
    expect(script.innerHTML).toBe('{"name":"\\u003c/script>\\u003cb>"}');
    expect(JSON.parse(script.innerHTML)).toEqual({ name: "</script><b>" });
  });

  it("marks the page as having no analytics, until it goes", async () => {
    const { unmount } = await render(<NoAnalytics />);
    expect(document.body.hasAttribute("data-no-analytics")).toBe(true);
    await unmount();
    expect(document.body.hasAttribute("data-no-analytics")).toBe(false);
  });
});

describe("Nav", () => {
  it("lists every group in the Groups menu, the local groups before the affinity groups", async () => {
    const { container } = await render(<Nav />);
    // The menu's link leads to the home page's map of local groups.
    const trigger = container.querySelector('nav a[href="#local-groups"]')!;
    expect(trigger.textContent).toBe("Groups");
    const links = [...trigger.nextElementSibling!.querySelectorAll("a")].map((a) => [
      a.getAttribute("href")!.replace(/\/$/, ""),
      a.textContent,
    ]);
    expect(links.map(([href]) => href).sort()).toEqual(groups.map((group) => group.href).sort());
    expect(links.slice(-affinityGroups.length)).toEqual(affinityGroups.map((group) => [group.href, group.menu]));
  });

  it("puts the local groups, in alphabetical order, and the affinity groups in two columns with headings", async () => {
    const { container } = await render(<Nav />);
    const menu = container.querySelector('nav a[href="#local-groups"]')!.nextElementSibling!;
    const columns = [...menu.children].map((column) => ({
      heading: column.getAttribute("aria-label"),
      shown: column.firstElementChild!.textContent,
      links: [...column.querySelectorAll("a")].map((a) => a.textContent!),
    }));
    expect(columns).toHaveLength(2);
    // Each column shows the heading it's labelled with.
    for (const { heading, shown } of columns) expect(shown).toBe(heading);
    const [local, communities] = columns;
    expect(local.links).toEqual(localGroups.map((group) => group.name).sort());
    expect(communities.links).toEqual(affinityGroups.map((group) => group.menu));
    expect(local.heading).not.toBe(communities.heading);
  });

  it("gives a menu of one kind of link a single column, with no heading", async () => {
    const { container } = await render(<Nav />);
    // Next's Link drops the path's closing slash.
    const menu = container.querySelector('nav a[aria-haspopup][href="/campaigns"]')!.nextElementSibling!;
    expect(menu.children).toHaveLength(1);
    expect(menu.firstElementChild!.getAttribute("aria-label")).toBeNull();
    expect(menu.firstElementChild!.firstElementChild!.tagName).toBe("A");
  });

  it("shows the PauseAI UK logo, and a group's branding on its page", async () => {
    const { container, rerender } = await render(<Nav />);
    await expect.element(page.getByRole("img", { name: "PauseAI UK" })).toBeInTheDocument();
    // At the top of every page, it's fetched before anything else.
    const logo = container.querySelector("header img")!;
    expect(logo.getAttribute("loading")).toBe("eager");
    expect(logo.getAttribute("fetchpriority")).toBe("high");
    // On the home page, in-page links stay in-page.
    expect(container.querySelector('nav a[href="#join"]')).not.toBeNull();

    navigation.pathname = "/manchester";
    await rerender(<Nav />);
    expect(container.querySelector("header img")?.getAttribute("src")).toContain("manchester_logo");
    expect(container.querySelector('nav a[href="/#join"]')).not.toBeNull();

    navigation.pathname = "/scotland/";
    await rerender(<Nav />);
    await expect.element(page.getByText("Scotland Group")).toBeVisible();

    // An affinity group's page, by the group's own words.
    navigation.pathname = "/parents";
    await rerender(<Nav />);
    expect(container.querySelector("header a")?.textContent).toBe(`PauseAI UK${groupNamed("Parents").words.label}`);
  });

  it("sets the header height for the stylesheet", async () => {
    await render(<Nav />);
    expect(document.documentElement.style.getPropertyValue("--site-header-h")).toMatch(/px$/);
  });

  it("measures nothing once the header is gone", async () => {
    // Going to a page without the header takes the header out of the page. The ResizeObserver reports it shrinking
    // to nothing, and the report can come after React has let go of it.
    const reports: ResizeObserverCallback[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(report: ResizeObserverCallback) {
          reports.push(report);
        }
        observe() {}
        disconnect() {}
      },
    );
    const { unmount } = await render(<Nav />);
    document.documentElement.style.setProperty("--site-header-h", "77px");
    await unmount();
    reports[0]([], {} as ResizeObserver);
    expect(document.documentElement.style.getPropertyValue("--site-header-h")).toBe("77px");
  });

  it("opens and closes the mobile menu", async () => {
    const { container } = await render(<Nav />);
    const burger = container.querySelector('button[aria-label="Menu"]') as HTMLElement;
    const nav = container.querySelector("nav")!;
    burger.click();
    await expect.element(nav).toBeVisible();
    expect(burger.getAttribute("aria-expanded")).toBe("true");
    burger.click();
    await expect.element(nav).not.toBeVisible();
    expect(burger.getAttribute("aria-expanded")).toBe("false");

    // A plain link closes the menu.
    burger.click();
    await expect.element(nav).toBeVisible();
    container.addEventListener("click", (e) => e.preventDefault());
    const people = [...nav.querySelectorAll("a")].find((a) => a.textContent === "People")!;
    people.click();
    await expect.element(nav).not.toBeVisible();

    // On a touch screen, a dropdown trigger's first tap keeps it open, and
    // the second, which follows the link, closes it.
    vi.spyOn(window, "matchMedia").mockImplementation(
      (q) => ({ matches: q === "(hover: none)", media: q }) as MediaQueryList,
    );
    burger.click();
    await expect.element(nav).toBeVisible();
    const trigger = nav.querySelector("[aria-haspopup]") as HTMLElement;
    trigger.click();
    await expect.element(trigger).toHaveAttribute("aria-expanded", "true");
    await expect.element(nav).toBeVisible();
    trigger.click();
    await expect.element(nav).not.toBeVisible();
    expect(container.querySelector('[aria-haspopup][aria-expanded="true"]')).toBeNull();

    // With a mouse, a trigger is a link, and closes the menu too.
    vi.restoreAllMocks();
    burger.click();
    await expect.element(nav).toBeVisible();
    trigger.click();
    await expect.element(nav).not.toBeVisible();
  });

  it("scrolls to a place on the home page every time, even when the URL already names it", async () => {
    // Next's Link does nothing for a URL it is already at; the home page's
    // in-page links are plain anchors, which the browser always follows.
    const { container } = await render(
      <>
        <Nav />
        <div style={{ height: 3000 }} />
        <div id="join" style={{ height: 100 }} />
      </>,
    );
    const join = container.querySelector('nav a[href="#join"]') as HTMLElement;
    for (let i = 0; i < 2; i++) {
      window.scrollTo(0, 0);
      join.click();
      await expect.poll(() => window.scrollY).toBeGreaterThan(2000);
    }
    window.scrollTo(0, 0);
    history.replaceState(null, "", location.pathname);
  });

  it("opens dropdowns with a tap on touch screens, one at a time", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (q) => ({ matches: q === "(hover: none)", media: q }) as MediaQueryList,
    );
    const { container } = await render(<Nav />);
    const [about, groups] = [...container.querySelectorAll<HTMLElement>("[aria-haspopup]")];
    const navigated = vi.fn();
    container.addEventListener("click", (e) => {
      if (!e.defaultPrevented) navigated();
      e.preventDefault();
    });

    about.click();
    await expect.element(about).toHaveAttribute("aria-expanded", "true");
    expect(about.getAttribute("aria-expanded")).toBe("true");
    expect(navigated).not.toHaveBeenCalled();

    groups.click();
    await expect.element(groups).toHaveAttribute("aria-expanded", "true");
    expect(about.getAttribute("aria-expanded")).toBe("false");

    // A second tap closes it, and lets the link through.
    groups.click();
    await expect.element(groups).toHaveAttribute("aria-expanded", "false");
    expect(navigated).toHaveBeenCalledTimes(1);

    // A tap outside closes an open one; a tap inside a dropdown doesn't.
    about.click();
    await expect.element(about).toHaveAttribute("aria-expanded", "true");
    (about.parentElement!.querySelector("[role=menuitem]") as HTMLElement).click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(about.getAttribute("aria-expanded")).toBe("true");
    document.body.click();
    await expect.element(about).toHaveAttribute("aria-expanded", "false");
  });

  it("leaves dropdown links to the mouse on hover screens", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation((q) => ({ matches: false, media: q }) as MediaQueryList);
    const { container } = await render(<Nav />);
    const about = container.querySelector("[aria-haspopup]") as HTMLElement;
    let prevented = true;
    container.addEventListener("click", (e) => {
      prevented = e.defaultPrevented;
      e.preventDefault();
    });
    about.click();
    expect(prevented).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(about.getAttribute("aria-expanded")).toBe("false");
  });

  it("shuts a dropdown once a link in it is chosen, though the pointer is still over it, until the pointer leaves", async () => {
    await page.viewport(1280, 800);
    const { container } = await render(
      <>
        <Nav />
        <p>Elsewhere</p>
      </>,
    );
    container.addEventListener("click", (e) => e.preventDefault());
    const trigger = container.querySelector<HTMLElement>("[aria-haspopup]")!;
    const item = trigger.parentElement!;
    // By element, not role: hidden, it's out of the accessibility tree.
    const link = page.elementLocator(item.querySelector("[role=menuitem]")!);

    await page.elementLocator(trigger).hover();
    await expect.element(link).toBeVisible();
    // Chosen with the pointer, which stays over the dropdown: neither the
    // hover nor focus left on the link holds it open.
    await link.click();
    await expect.element(link).not.toBeVisible();
    expect(item.matches(":hover")).toBe(true);
    expect(item.matches(":focus-within")).toBe(false);

    // Once the pointer has left, hovering opens it again.
    await page.getByText("Elsewhere").hover();
    await page.elementLocator(trigger).hover();
    await expect.element(link).toBeVisible();

    // So does focus, from the keyboard, after a choice.
    await link.click();
    await expect.element(link).not.toBeVisible();
    trigger.focus();
    await expect.element(link).toBeVisible();
  });

  it("closes the menu and dropdowns on a new page", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation((q) => ({ matches: true, media: q }) as MediaQueryList);
    const { container, rerender } = await render(<Nav />);
    container.addEventListener("click", (e) => e.preventDefault());
    (container.querySelector('button[aria-label="Menu"]') as HTMLElement).click();
    (container.querySelector("[aria-haspopup]") as HTMLElement).click();
    await expect
      .element(container.querySelector<HTMLElement>("[aria-haspopup]")!)
      .toHaveAttribute("aria-expanded", "true");
    await expect.element(container.querySelector("nav")!).toBeVisible();

    navigation.pathname = "/people";
    await rerender(<Nav />);
    await expect.element(container.querySelector("nav")!).not.toBeVisible();
    expect(container.querySelector('[aria-haspopup][aria-expanded="true"]')).toBeNull();

    // A tap on the new page acts on the new page's closed menu.
    (container.querySelector('button[aria-label="Menu"]') as HTMLElement).click();
    await expect.element(container.querySelector("nav")!).toBeVisible();
    expect(container.querySelector('[aria-haspopup][aria-expanded="true"]')).toBeNull();
  });

  it("stops listening for taps outside when it goes", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation((q) => ({ matches: true, media: q }) as MediaQueryList);
    const { container, unmount } = await render(<Nav />);
    container.addEventListener("click", (e) => e.preventDefault());
    (container.querySelector("[aria-haspopup]") as HTMLElement).click();
    await expect
      .element(container.querySelector<HTMLElement>("[aria-haspopup]")!)
      .toHaveAttribute("aria-expanded", "true");
    await unmount();
    // A listener left behind would look for the dropdowns, which are gone, and throw.
    document.body.click();
  });
});

describe("cookieDomains", () => {
  it("lists the host and each parent domain", () => {
    expect(cookieDomains("www.pauseai.uk")).toEqual(["www.pauseai.uk", ".www.pauseai.uk", ".pauseai.uk"]);
    expect(cookieDomains("localhost")).toEqual(["localhost"]);
  });
});

describe("CookieConsent", () => {
  const CONSENT = "pauseai-cookie-consent-v2";
  const ANALYTICS_ONLY_CONSENT = "pauseai-cookie-consent";
  const GA_DISABLED = "ga-disable-G-DLLRWZCYD7";
  const banner = () => document.querySelector('[role=dialog][aria-label="Cookie consent"]');
  const gaDisabled = () => (window as unknown as Record<string, unknown>)[GA_DISABLED];
  /** The gtag commands queued so far, as arrays, leaving out Tag Manager's start event. */
  const commands = () =>
    (w.dataLayer ?? []).filter((e) => !("event" in (e as object))).map((e) => Array.from(e as ArrayLike<unknown>));
  const consent = (choice: string) => ({
    ad_storage: choice,
    analytics_storage: choice,
    ad_user_data: choice,
    ad_personalization: choice,
  });
  let scripts: string[];

  beforeEach(() => {
    localStorage.clear();
    delete w.__gaLoaded;
    delete w.dataLayer;
    delete w.gtag;
    delete (window as unknown as Record<string, unknown>)[GA_DISABLED];
    document.body.removeAttribute("data-no-analytics");
    scripts = [];
    // Record the analytics scripts instead of loading them.
    vi.spyOn(HTMLScriptElement.prototype, "src", "set").mockImplementation((v) => scripts.push(v));
  });

  function Page({ analytics = true }: { analytics?: boolean }) {
    return (
      <CookieConsent analytics={analytics}>
        <CookieSettingsLink />
      </CookieConsent>
    );
  }

  function googleCookies() {
    return document.cookie
      .split(";")
      .map((c) => c.split("=")[0].trim())
      .filter((n) => n.startsWith("_ga") || n === "_gid" || n.startsWith("_gcl_"));
  }

  function setGoogleCookies() {
    for (const name of ["_ga", "_ga_DLLRWZCYD7", "_gid", "_gcl_au", "_gcl_aw"]) document.cookie = `${name}=1; path=/`;
    document.cookie = "other=keep; path=/";
    localStorage.setItem("_gcl_ls", "{}");
  }

  it("asks on a first visit and loads nothing of Google's until then", async () => {
    await render(<Page />);
    await expect.element(page.getByRole("dialog", { name: "Cookie consent" })).toBeVisible();
    expect(scripts).toEqual([]);
    expect(w.dataLayer).toBeUndefined();
    expect(w.gtag).toBeUndefined();
    expect(gaDisabled()).toBe(true);
  });

  it("offers Accept and Decline alike", async () => {
    await render(<Page />);
    const accept = page.getByRole("button", { name: "Accept" }).element();
    const decline = page.getByRole("button", { name: "Decline" }).element();
    expect(decline.className).toBe(accept.className);
  });

  it("clears Google's cookies left from before consent was asked for", async () => {
    setGoogleCookies();
    await render(<Page />);
    expect(googleCookies()).toEqual([]);
    expect(localStorage.getItem("_gcl_ls")).toBeNull();
    expect(document.cookie).toContain("other=keep");
  });

  it("on Accept, sets Consent Mode's default before any script, grants it, then loads Tag Manager and Analytics once", async () => {
    await render(<Page />);
    await page.getByRole("button", { name: "Accept" }).click();
    expect(localStorage.getItem(CONSENT)).toBe("accepted");
    expect(banner()).toBeNull();
    expect(gaDisabled()).toBe(false);
    expect(scripts).toEqual([expect.stringContaining("gtm.js?id=GTM-"), expect.stringContaining("gtag/js?id=G-")]);
    const queued = commands();
    expect(queued.slice(0, 2)).toEqual([
      ["consent", "default", consent("denied")],
      ["consent", "update", consent("granted")],
    ]);
    expect(queued.slice(2).map(([c]) => c)).toEqual(["js", "config"]);
    expect(w.dataLayer!.findIndex((e) => "event" in (e as object))).toBe(2);
    // gtag queues Arguments objects, which is what gtag.js reads.
    expect(Object.prototype.toString.call(w.dataLayer![0])).toBe("[object Arguments]");
  });

  it("loads straight away, and once, for someone who accepted before", async () => {
    localStorage.setItem(CONSENT, "accepted");
    const { unmount } = await render(<Page />);
    expect(banner()).toBeNull();
    expect(scripts).toHaveLength(2);
    await unmount();
    await render(<Page />);
    expect(scripts).toHaveLength(2);
    expect(commands().at(-1)).toEqual(["consent", "update", consent("granted")]);
  });

  it("declining loads nothing, clears Google's cookies and is remembered", async () => {
    const reload = vi.fn();
    vi.stubGlobal("navigation", { reload });
    await render(<Page />);
    setGoogleCookies();
    await page.getByRole("button", { name: "Decline" }).click();
    expect(localStorage.getItem(CONSENT)).toBe("declined");
    expect(banner()).toBeNull();
    expect(scripts).toEqual([]);
    expect(googleCookies()).toEqual([]);
    expect(localStorage.getItem("_gcl_ls")).toBeNull();
    expect(document.cookie).toContain("other=keep");
    // Nothing was loaded, so there is nothing to reload away.
    expect(reload).not.toHaveBeenCalled();
  });

  it("asks again someone who accepted the banner that asked about analytics alone", async () => {
    localStorage.setItem(ANALYTICS_ONLY_CONSENT, "accepted");
    await render(<Page />);
    await expect.element(page.getByRole("dialog", { name: "Cookie consent" })).toBeVisible();
    expect(scripts).toEqual([]);
  });

  it("doesn't ask again someone who declined the banner that asked about analytics alone", async () => {
    localStorage.setItem(ANALYTICS_ONLY_CONSENT, "declined");
    await render(<Page />);
    expect(banner()).toBeNull();
    expect(scripts).toEqual([]);
  });

  it("withdrawing consent denies it to the tags already running, clears their cookies and reloads the page without them", async () => {
    const reload = vi.fn();
    vi.stubGlobal("navigation", { reload });
    localStorage.setItem(CONSENT, "accepted");
    await render(<Page />);
    setGoogleCookies();
    await page.getByRole("link", { name: "Cookie settings" }).click();
    await page.getByRole("button", { name: "Decline" }).click();
    expect(commands().at(-1)).toEqual(["consent", "update", consent("denied")]);
    expect(gaDisabled()).toBe(true);
    expect(googleCookies()).toEqual([]);
    expect(localStorage.getItem(CONSENT)).toBe("declined");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("where the browser can't reload, keeps the page with consent denied, and an Accept grants it again", async () => {
    vi.stubGlobal("navigation", undefined);
    localStorage.setItem(CONSENT, "accepted");
    await render(<Page />);
    await page.getByRole("link", { name: "Cookie settings" }).click();
    await page.getByRole("button", { name: "Decline" }).click();
    expect(commands().at(-1)).toEqual(["consent", "update", consent("denied")]);
    await page.getByRole("link", { name: "Cookie settings" }).click();
    await page.getByRole("button", { name: "Accept" }).click();
    expect(commands().at(-1)).toEqual(["consent", "update", consent("granted")]);
    expect(gaDisabled()).toBe(false);
    expect(scripts).toHaveLength(2);
  });

  it("doesn't ask again, or load anything, for someone who declined before", async () => {
    localStorage.setItem(CONSENT, "declined");
    await render(<Page />);
    expect(banner()).toBeNull();
    expect(scripts).toEqual([]);
    await page.getByRole("link", { name: "Cookie settings" }).click();
    await page.getByRole("link", { name: "Cookie settings" }).click();
    expect(document.querySelectorAll('[role=dialog][aria-label="Cookie consent"]')).toHaveLength(1);
  });

  it("does nothing in a build without analytics, whatever was chosen before", async () => {
    localStorage.setItem(CONSENT, "accepted");
    await render(<Page analytics={false} />);
    expect(scripts).toEqual([]);
    expect(banner()).toBeNull();
    await page.getByRole("link", { name: "Cookie settings" }).click();
    expect(banner()).toBeNull();
  });

  it("does nothing on a page that opts out of analytics", async () => {
    document.body.setAttribute("data-no-analytics", "");
    await render(<Page />);
    expect(scripts).toEqual([]);
    expect(banner()).toBeNull();
    await page.getByRole("link", { name: "Cookie settings" }).click();
    expect(banner()).toBeNull();
  });

  it("still asks, and works, when the browser blocks storage", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new DOMException("blocked");
      },
      setItem: () => {
        throw new DOMException("blocked");
      },
      removeItem: () => {
        throw new DOMException("blocked");
      },
    });
    await render(<Page />);
    await expect.element(page.getByRole("dialog", { name: "Cookie consent" })).toBeVisible();
    expect(scripts).toEqual([]);
    await page.getByRole("button", { name: "Accept" }).click();
    expect(scripts).toHaveLength(2);
    expect(banner()).toBeNull();
  });

  it("uses an existing dataLayer", async () => {
    w.dataLayer = ["existing"];
    localStorage.setItem(CONSENT, "accepted");
    await render(<Page />);
    expect(w.dataLayer[0]).toBe("existing");
  });

  it("opens from the footer's link", async () => {
    localStorage.setItem(CONSENT, "declined");
    await render(
      <CookieConsent analytics>
        <Footer />
      </CookieConsent>,
    );
    await page.getByRole("link", { name: "Cookie settings" }).click();
    await expect.element(page.getByRole("dialog", { name: "Cookie consent" })).toBeVisible();
  });
});

import { OrganisationProvider } from "@/components/layout/Organisation";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { staffHref } from "@/lib/staff-links";
import Tag from "@/components/ui/Tag";
import type React from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { TextInput } from "@/components/ui/Controls";
import ExternalLink from "./ExternalLink";
import StaffPage from "./StaffPage";
import Tabs from "./Tabs";
import FilterBarLines from "./FilterBarLines";
import { filteredTitle, filterWords, type Filter } from "@/lib/staff-list-filters";
import FilterBar from "./FilterBar";
import Menu from "./Menu";
import MenuSelect from "./MenuSelect";
import Bubble, { BubbleBox } from "@/components/ui/Bubble";
import { bubbleTrigger } from "@/components/ui/bubble-trigger";
import ListFrame, { ListTable, ListTitle, type ListColumn } from "./ListFrame";
import NavFold from "./NavFold";
import FormPending from "./FormPending";
import PageHead from "./PageHead";
import Band, { BandFact } from "./Band";
import Counts, { countsOpening } from "./Counts";
import DownloadMenu from "./DownloadMenu";
import Empty from "./Empty";
import Grid, { Card, Column } from "./Grid";
import Rows, { Row } from "./Rows";
import Progress from "./Progress";
import CopyButton from "./CopyButton";
import Shortened, { cutAtWord } from "./Shortened";
import When from "./When";

import { renderToString } from "react-dom/server";
import { navFoldCookie } from "@/lib/staff-nav";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { shellCopy } from "../shell/copy";

describe("ExternalLink", () => {
  it("opens in a new tab with no referrer, with an arrow, and a description saying so", async () => {
    await render(<ExternalLink href="https://example.org/">The letter</ExternalLink>);
    const link = page.getByRole("link", { name: "The letter", exact: true });
    await expect.element(link).toHaveAttribute("href", "https://example.org/");
    await expect.element(link).toHaveAttribute("target", "_blank");
    await expect.element(link).toHaveAttribute("rel", "noreferrer");
    await expect.element(link).toHaveAccessibleDescription("(opens in a new tab)");
    expect(link.element().textContent).toBe("The letter");
    expect(getComputedStyle(link.element(), "::after").maskImage).toContain("svg");
  });

  it("refuses a staff page, which StaffLink goes to", () => {
    expect(() => renderToString(<ExternalLink href={staffHref.me}>My account</ExternalLink>)).toThrow(/use StaffLink/);
  });
});

describe("FilterBarLines", () => {
  it("doesn't count a chip's menu, open or shut, as taking room in the row", async () => {
    const screen = await render(
      <div style={{ width: 400 }}>
        <FilterBarLines className="row">
          <span style={{ display: "inline-block", width: 100 }}>Search</span>
          <span style={{ display: "flex", columnGap: 100 }}>
            <button type="button" popoverTarget="wide" style={{ width: 100 }}>
              Chip
            </button>
            <div id="wide" popover="auto" style={{ width: 600 }}>
              A long menu
            </div>
          </span>
        </FilterBarLines>
      </div>,
    );
    const row = screen.container.querySelector<HTMLElement>(".row")!;
    await page.getByRole("button", { name: "Chip" }).click();
    await expect.element(page.getByText("A long menu")).toBeVisible();
    // Long enough for a resize to have been measured.
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    expect(row.hasAttribute("data-stacked")).toBe(false);
  });

  it("counts a box that grows at what it asks for, so a bar that has room again stops being stacked", async () => {
    const bar = (width: number) => (
      <div style={{ width }}>
        <FilterBarLines className="growing">
          <span style={{ flex: "1 1 100px" }}>Search</span>
          <span style={{ display: "flex" }}>
            <span style={{ width: 100 }}>Chip</span>
          </span>
        </FilterBarLines>
      </div>
    );
    const screen = await render(
      <>
        <style>
          {".growing { display: flex; flex-wrap: wrap; } .growing, .growing > :last-child { column-gap: 12px; }"}
        </style>
        {bar(200)}
      </>,
    );
    const row = screen.container.querySelector<HTMLElement>(".growing")!;
    await expect.poll(() => row.hasAttribute("data-stacked")).toBe(true);
    await screen.rerender(
      <>
        <style>
          {".growing { display: flex; flex-wrap: wrap; } .growing, .growing > :last-child { column-gap: 12px; }"}
        </style>
        {bar(400)}
      </>,
    );
    await expect.poll(() => row.hasAttribute("data-stacked")).toBe(false);
  });

  const lines = (width: string) => (
    <div style={{ width }}>
      <style>{".row, .row > :last-child { column-gap: 12px; }"}</style>
      <FilterBarLines className="row">
        <span style={{ display: "inline-block", width: "100px" }}>Search</span>
        <span style={{ display: "inline-block", width: "100px" }}>Saved</span>
        <span>
          <span style={{ display: "inline-block", width: "100px" }}>One</span>
          <span style={{ display: "inline-block", width: "100px" }}>Two</span>
        </span>
      </FilterBarLines>
    </div>
  );
  const stacked = () => document.querySelector(".row")!.hasAttribute("data-stacked");

  it("is stacked only when all it holds wouldn't fit on one line, counting the last child's children side by side", async () => {
    const { rerender } = await render(lines("500px"));
    await expect.poll(stacked).toBe(false);
    await rerender(lines("350px"));
    await expect.poll(stacked).toBe(true);
    await rerender(lines("500px"));
    await expect.poll(stacked).toBe(false);
  });
});

describe("StaffPage", () => {
  it("is the page's main landmark, the full width", async () => {
    await render(
      <StaffPage>
        <h1>Heading</h1>
      </StaffPage>,
    );
    const main = page.getByRole("main");
    await expect.element(main.getByRole("heading", { name: "Heading" })).toBeVisible();
    expect(getComputedStyle(main.element()).width).toBe(`${document.body.clientWidth}px`);
  });

  it("frames a part of a staff page the same way inside another page's main", async () => {
    const { container } = await render(
      <StaffPage as="div">
        <h1>Heading</h1>
      </StaffPage>,
    );
    await expect.element(page.getByRole("main")).not.toBeInTheDocument();
    const div = container.firstElementChild as HTMLElement;
    expect(div.tagName).toBe("DIV");
    expect(getComputedStyle(container.querySelector("h1")!.parentElement!).paddingTop).toBe("32px");
  });

  it("puts the navigation in a column beside the page on a wide screen, and above it on a phone", async () => {
    await page.viewport(1280, 800);
    const { container } = await render(
      <StaffPage nav={<nav aria-label="Pages">links</nav>}>
        <h1>Heading</h1>
      </StaffPage>,
    );
    const nav = page.getByRole("navigation", { name: "Pages" }).element();
    const heading = page.getByRole("heading", { name: "Heading" }).element();
    expect(nav.getBoundingClientRect().right).toBeLessThanOrEqual(heading.getBoundingClientRect().left);
    // The column is tinted, so it reads apart from the page.
    const side = nav.parentElement!;
    expect(getComputedStyle(side).backgroundColor).not.toBe(
      getComputedStyle(container.firstElementChild!).backgroundColor,
    );
    expect(getComputedStyle(container.firstElementChild!).gridTemplateColumns.split(" ")).toHaveLength(2);
    await page.viewport(390, 800);
    expect(nav.getBoundingClientRect().bottom).toBeLessThanOrEqual(heading.getBoundingClientRect().top);
    // A short page keeps its spare height: the navigation's row is only as tall as the navigation.
    const padding = parseFloat(getComputedStyle(side).paddingTop) + parseFloat(getComputedStyle(side).paddingBottom);
    const border = parseFloat(getComputedStyle(side).borderBottomWidth);
    expect(side.getBoundingClientRect().height).toBeCloseTo(nav.getBoundingClientRect().height + padding + border, 0);
  });

  it("sets the compact density on what's in it", async () => {
    await page.viewport(1280, 800);
    await render(
      <>
        <TextInput aria-label="Outside" />
        <StaffPage>
          <TextInput aria-label="Inside" />
        </StaffPage>
      </>,
    );
    const height = (name: string) => page.getByRole("textbox", { name }).element().getBoundingClientRect().height;
    expect(height("Outside")).toBe(48);
    expect(height("Inside")).toBe(36);
  });
});

describe("PageHead", () => {
  it("puts what the page is right under the title, clear of the button at any width", async () => {
    await render(
      <div style={{ width: "22rem" }}>
        <PageHead
          action={<button type="button">New mailing with long words</button>}
          intro="What the page is, at length"
        >
          Mailings
        </PageHead>
      </div>,
    );
    const words = page.getByText("What the page is, at length").element().getBoundingClientRect();
    const title = page.getByRole("heading", { level: 1 }).element().getBoundingClientRect();
    const button = page.getByRole("button").element().getBoundingClientRect();
    expect(words.top).toBeGreaterThanOrEqual(title.bottom);
    expect(words.bottom <= button.top || words.right <= button.left).toBe(true);
  });

  it("is the page's heading alone, with no line under it and nothing at its right", async () => {
    const { container } = await render(<PageHead>Audit log</PageHead>);
    await expect.element(page.getByRole("heading", { level: 1, name: "Audit log" })).toBeVisible();
    expect(container.querySelectorAll("p")).toHaveLength(0);
    expect(page.getByRole("banner").element().children).toHaveLength(1);
  });

  it("has its button at the title's right", async () => {
    await page.viewport(1280, 800);
    await render(<PageHead action={<button type="button">New mailing</button>}>Mailings</PageHead>);
    const title = page.getByRole("heading", { level: 1, name: "Mailings" }).element().getBoundingClientRect();
    const button = page.getByRole("button", { name: "New mailing" }).element().getBoundingClientRect();
    expect(button.left).toBeGreaterThan(title.right);
  });

  it("says what the page is in a line quieter than the page's text", async () => {
    await render(<PageHead intro="Our events">Events</PageHead>);
    const line = page.getByRole("banner").element().querySelector("p")!;
    expect(line.textContent).toBe("Our events");
    expect(getComputedStyle(line).color).not.toBe(getComputedStyle(document.body).color);
  });

  it("leads the title with an icon, puts tags beside it, and its facts in a line, leaving out one that's nothing", async () => {
    await render(
      <PageHead
        lead={<span role="img" aria-label="From Luma" />}
        tags={<Tag>Sent</Tag>}
        facts={[
          <a key="who" href="#who">
            Jane Smith MP
          </a>,
          null,
          "Example North",
          false,
          "",
        ]}
      >
        A letter
      </PageHead>,
    );
    const head = page.getByRole("banner");
    const lead = head.getByRole("img", { name: "From Luma" }).element();
    const title = head.getByRole("heading", { level: 1 }).element();
    expect(lead.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await expect.element(head.getByText("Sent")).toBeVisible();
    expect(head.element().querySelector("p")!.textContent).toBe("Jane Smith MP · Example North");
    await expect.element(head.getByRole("link", { name: "Jane Smith MP" })).toBeVisible();
  });

  it("keeps the same space under it, whatever follows", async () => {
    const { container } = await render(
      <div>
        <PageHead>Mailings</PageHead>
        <p style={{ margin: 0 }}>The page</p>
      </div>,
    );
    const head = page.getByRole("banner").element().getBoundingClientRect();
    const next = container.querySelector("div > p")!.getBoundingClientRect();
    expect(next.top - head.bottom).toBe(24);
  });
});

describe("Tabs", () => {
  it("is a row of links, the chosen one marked as the page", async () => {
    await render(
      <Tabs
        label="House"
        current="lords"
        tabs={[
          { key: "", label: "All", href: staffHref.politicians },
          { key: "lords", label: "Lords", href: `${staffHref.politicians}?house=lords` },
        ]}
      />,
    );
    const nav = page.getByRole("navigation", { name: "House" });
    await expect.element(nav.getByRole("link", { name: "All" })).not.toHaveAttribute("aria-current");
    await expect.element(nav.getByRole("link", { name: "Lords" })).toHaveAttribute("aria-current", "page");
    await expect
      .element(nav.getByRole("link", { name: "Lords" }))
      .toHaveAttribute("href", `${staffHref.politicians}?house=lords`);
  });

  it("shows a tab's count after its words, in a pill, orange, or grey when asked", async () => {
    await render(
      <Tabs
        label="House"
        current=""
        tabs={[
          { key: "ticked", label: "Ticked", href: "/x", badge: 4 },
          { key: "others", label: "Others", href: "/y", badge: 2, badgeTone: "grey" },
        ]}
      />,
    );
    await expect.element(page.getByRole("link", { name: "Ticked 4" })).toBeVisible();
    await expect.element(page.getByText("4", { exact: true })).toHaveAttribute("data-tone", "orange");
    await expect.element(page.getByText("2", { exact: true })).toHaveAttribute("data-tone", "grey");
  });
});

describe("Menu", () => {
  it("is a button that opens its box, and a click elsewhere closes it", async () => {
    await render(
      <Menu id="m" label="Choose" trigger="look">
        <p>Inside</p>
      </Menu>,
    );
    const button = page.getByRole("button", { name: "Choose" });
    expect(button.element().className).toBe("look");
    await expect.element(page.getByText("Inside")).not.toBeVisible();
    await button.click();
    await expect.element(page.getByText("Inside")).toBeVisible();
    document.body.click();
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByText("Inside")).not.toBeVisible();
  });
});

describe("Menu, named and wide", () => {
  it("takes its button's name from `name`, for a label that's only a glyph", async () => {
    await render(
      <Menu id="m" label="⋯" name="More">
        <p>Inside</p>
      </Menu>,
    );
    await expect.element(page.getByRole("button", { name: "More" })).toBeVisible();
  });

  it("is wider than its usual box with `wide`, however little it holds", async () => {
    await render(
      <Menu id="m" label="Choose" wide>
        <p>In</p>
      </Menu>,
    );
    await page.getByRole("button", { name: "Choose" }).click();
    expect(document.querySelector("#m")!.getBoundingClientRect().width).toBeGreaterThan(22 * 16);
  });
});

describe("Bubble", () => {
  /** The middle of a box, across. */
  const middle = (el: Element) => {
    const box = el.getBoundingClientRect();
    return box.left + box.width / 2;
  };

  it("opens under its button, pointing to its middle, inside the window, wherever the button is", async () => {
    await render(
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <Bubble id="left" label="Left" trigger="look">
          <p>Words on the left, long enough to want more room than there is beside the button.</p>
        </Bubble>
        <Bubble id="right" label="Right" name="On the right">
          <p>Words on the right, long enough to want more room than there is beside the button.</p>
        </Bubble>
      </div>,
    );
    expect(page.getByRole("button", { name: "Left" }).element().className).toBe("look");
    for (const name of ["Left", "On the right"]) {
      const button = page.getByRole("button", { name }).element();
      await page.getByRole("button", { name }).click();
      const bubble = document.querySelector<HTMLElement>(":popover-open")!;
      await expect.element(bubble).toBeVisible();
      const pointer = bubble.querySelector("[aria-hidden]")!;
      expect(Math.abs(middle(pointer) - middle(button))).toBeLessThan(1);
      const box = bubble.getBoundingClientRect();
      expect(box.top).toBeGreaterThan(button.getBoundingClientRect().bottom);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(window.innerWidth);
      await userEvent.keyboard("{Escape}");
      await expect.element(bubble).not.toBeVisible();
    }
  });

  it("opens under what --bubble-under names, its pointer still at its button's middle", async () => {
    await render(
      <div style={{ anchorName: "--the-row", "--row": "--the-row" } as React.CSSProperties}>
        <button type="button" {...bubbleTrigger("under")}>
          Under
        </button>
        <p>The words of the row, under its button</p>
        <BubbleBox id="under" className="under">
          <p>Inside</p>
        </BubbleBox>
        <style>{".under { --bubble-under: var(--row); }"}</style>
      </div>,
    );
    const button = page.getByRole("button", { name: "Under" }).element();
    await page.getByRole("button", { name: "Under" }).click();
    const bubble = document.getElementById("under")!;
    await expect.element(bubble).toBeVisible();
    const words = page.getByText("The words of the row, under its button").element().getBoundingClientRect();
    expect(bubble.getBoundingClientRect().top).toBeGreaterThan(words.bottom);
    expect(Math.abs(middle(bubble.querySelector("[aria-hidden]")!) - middle(button))).toBeLessThan(1);
  });

  it("opening with no room under it, scrolls the page to show it whole, its button still in view", async () => {
    await render(
      <>
        <div style={{ height: `${window.innerHeight - 40}px` }} />
        <Bubble id="low" label="Low">
          <p style={{ height: "200px" }}>Tall words</p>
        </Bubble>
        <div style={{ height: "1000px" }} />
      </>,
    );
    const scrolled = vi.spyOn(window, "scrollBy");
    await page.getByRole("button", { name: "Low" }).click();
    await expect.poll(() => scrolled.mock.calls.length).toBe(1);
    // At once: a press on what's in the bubble mustn't land while the page is still moving.
    expect(scrolled.mock.calls[0][0]).toMatchObject({ behavior: "instant" });
    await expect
      .poll(() => document.getElementById("low")!.getBoundingClientRect().bottom)
      .toBeLessThanOrEqual(window.innerHeight);
    expect(page.getByRole("button", { name: "Low" }).element().getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    // The page was long enough to scroll that far, so it's left as long as it was.
    expect(document.body.style.paddingBottom).toBe("");
    scrolled.mockRestore();
  });

  it("at the foot of a page too short to scroll it into view, lengthens the page while it's open", async () => {
    const low = (
      <>
        <div style={{ height: `${window.innerHeight - 40}px` }} />
        <Bubble id="foot" label="Foot">
          <p style={{ height: "200px" }}>Tall words</p>
        </Bubble>
      </>
    );
    const { unmount } = await render(low);
    const bottom = () => document.getElementById("foot")!.getBoundingClientRect().bottom;
    await page.getByRole("button", { name: "Foot" }).click();
    await expect.poll(bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(parseFloat(document.body.style.paddingBottom)).toBeGreaterThan(0);
    // Closed, the page is as long as it was; and so it is when the bubble goes while it's open.
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => document.body.style.paddingBottom).toBe("");
    await page.getByRole("button", { name: "Foot" }).click();
    await expect.poll(() => parseFloat(document.body.style.paddingBottom)).toBeGreaterThan(0);
    await unmount();
    expect(document.body.style.paddingBottom).toBe("");
  });

  it("has a box alone for a button of its own, taking a class for its width", async () => {
    await render(
      <>
        <button type="button" {...bubbleTrigger("own")}>
          Own
        </button>
        <BubbleBox id="own" className="wide">
          <p>Inside</p>
        </BubbleBox>
      </>,
    );
    expect(document.getElementById("own")!.classList).toContain("wide");
    await page.getByRole("button", { name: "Own" }).click();
    await expect.element(page.getByText("Inside")).toBeVisible();
  });

  it("with hover, opens while a mouse that moved onto its button rests there or on it, and a click keeps it open; a touch doesn't", async () => {
    await render(
      <StaffPage as="div">
        <Bubble id="hovered" label="Hover me" hover>
          <p>Who it is for</p>
        </Bubble>
        <p>Elsewhere</p>
      </StaffPage>,
    );
    const button = page.getByRole("button", { name: "Hover me" });
    const bubble = document.getElementById("hovered")!;
    const isOpen = () => bubble.matches(":popover-open");
    // A touch passes it by.
    button.element().dispatchEvent(new PointerEvent("pointermove", { pointerType: "touch" }));
    button.element().dispatchEvent(new PointerEvent("pointerleave", { pointerType: "touch" }));
    bubble.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "touch" }));
    // Passing over closed, it stays closed: the mouse in and out at once, as a pointer moved by a test may take
    // longer than the bubble waits to open.
    button.element().dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse" }));
    button.element().dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse" }));
    button.element().dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
    await new Promise((done) => setTimeout(done, 400));
    expect(isOpen()).toBe(false);
    // A button that comes to lie under a still mouse, as a page loads under where the last was clicked, stays closed.
    button.element().dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    await new Promise((done) => setTimeout(done, 400));
    expect(isOpen()).toBe(false);
    button.element().dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
    // Resting on it opens it, and it stays open over the bubble.
    await userEvent.hover(button);
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    await userEvent.hover(page.getByText("Who it is for"));
    await new Promise((done) => setTimeout(done, 400));
    expect(isOpen()).toBe(true);
    // Leaving both closes it.
    await userEvent.hover(page.getByText("Elsewhere"));
    await vi.waitFor(() => expect(isOpen()).toBe(false));
    // A click while it's open that way keeps it, after the mouse goes.
    await userEvent.hover(button);
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    await button.click();
    await userEvent.hover(page.getByText("Elsewhere"));
    await new Promise((done) => setTimeout(done, 400));
    expect(isOpen()).toBe(true);
    // Escape closes it; a click then opens it as any bubble's does.
    await userEvent.keyboard("{Escape}");
    expect(isOpen()).toBe(false);
    await button.click();
    expect(isOpen()).toBe(true);
  });

  it("with hover, stays open after a click quicker than the hover, once the mouse goes", async () => {
    await render(
      <StaffPage as="div">
        <Bubble id="clicked" label="Click me" hover>
          <p>Who it is for</p>
        </Bubble>
        <p>Elsewhere</p>
      </StaffPage>,
    );
    const button = page.getByRole("button", { name: "Click me" });
    const bubble = document.getElementById("clicked")!;
    // The mouse comes onto the button and clicks before the bubble would open by hover.
    button.element().dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse" }));
    (button.element() as HTMLButtonElement).click();
    expect(bubble.matches(":popover-open")).toBe(true);
    // Past when the hover would have opened it, the mouse leaves: the click opened it for good.
    await new Promise((done) => setTimeout(done, 400));
    button.element().dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
    await new Promise((done) => setTimeout(done, 400));
    expect(bubble.matches(":popover-open")).toBe(true);
  });
});

describe("FilterBar", () => {
  const filters: Filter[] = [
    { name: "kind", label: "Kind", options: [{ value: "a", label: "A" }] },
    { name: "ask", label: "Ask", options: [{ value: "x", label: "X" }] },
    {
      name: "answer",
      label: "Answer",
      after: "ask",
      options: [
        { value: "", label: "Any" },
        { value: "yes", label: "Yes" },
      ],
    },
  ];
  const bar = (values: Record<string, string>) => (
    <FilterBar path="/list" values={values} search={{ name: "q", label: "Search" }} filters={filters} keep={["tab"]} />
  );
  const links = () => [...document.querySelectorAll("[popover]:popover-open a")].map((a) => a.getAttribute("href"));

  it("with nothing on, is the search, its button and + Filter, offering only what needs nothing else", async () => {
    await render(bar({ tab: "t" }));
    await expect.element(page.getByRole("searchbox", { name: "Search" })).toHaveValue("");
    await expect.element(page.getByRole("link", { name: staffVocabulary.filters.clearSearch })).not.toBeInTheDocument();
    await expect.element(page.getByRole("link", { name: staffVocabulary.resetFilters })).not.toBeInTheDocument();
    await page.getByRole("button", { name: staffVocabulary.filters.add }).click();
    expect(links()).toEqual(["/list?tab=t&kind=a", "/list?tab=t&ask=x"]);
    // The search keeps the other values as they are.
    const form = page.getByRole("search").element() as HTMLFormElement;
    expect([form.method, form.getAttribute("action"), new FormData(form).get("tab")]).toEqual(["get", "/list", "t"]);
  });

  it("with filters on: a chip each, the one after another its second half; removing one removes what comes after it", async () => {
    await render(bar({ q: "jo", ask: "x", answer: "maybe", page: "3", tab: "t" }));
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.filters.clearSearch }))
      .toHaveAttribute("href", "/list?ask=x&answer=maybe&tab=t");
    const form = page.getByRole("search").element() as HTMLFormElement;
    expect(new FormData(form).has("page")).toBe(false);
    // One lozenge, named for the first, its halves the choices made, an unknown one as it is.
    const pair = page.getByRole("group", { name: "Ask" });
    expect(
      pair
        .getByRole("button")
        .all()
        .map((b) => b.element().textContent),
    ).toEqual(["X", "maybe"]);
    await pair.getByRole("button", { name: "X" }).click();
    expect(links()).toEqual(["/list?q=jo&ask=x&tab=t", "/list?q=jo&tab=t"]);
    // The second half has no remove: its blank choice takes it off.
    await pair.getByRole("button", { name: "maybe" }).click();
    expect(links()).toEqual(["/list?q=jo&ask=x&tab=t", "/list?q=jo&ask=x&answer=yes&tab=t"]);
    expect(document.querySelector("[popover]:popover-open a[aria-current]")).toBeNull();
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.resetFilters }))
      .toHaveAttribute("href", "/list?tab=t");
  });

  it("names the second half by its blank choice until one is made, and one after nothing on is its own chip", async () => {
    const { rerender } = await render(bar({ ask: "x" }));
    expect(
      page
        .getByRole("group", { name: "Ask" })
        .getByRole("button")
        .all()
        .map((b) => b.element().textContent),
    ).toEqual(["X", "Any"]);
    await rerender(bar({ answer: "yes" }));
    await page.getByRole("button", { name: "Answer: Yes" }).click();
    expect(links()).toEqual(["/list", "/list?answer=yes", "/list"]);
  });

  it("has no + Filter once every filter is on, and Clear filters for a search alone", async () => {
    const { rerender } = await render(bar({ kind: "a", ask: "x", answer: "yes" }));
    await expect.element(page.getByRole("button", { name: staffVocabulary.filters.add })).not.toBeInTheDocument();
    await page.getByRole("button", { name: "Kind: A" }).click();
    expect(document.querySelector("[popover]:popover-open a[aria-current]")!.textContent).toBe("A");
    await rerender(bar({ q: "jo" }));
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.resetFilters }))
      .toHaveAttribute("href", "/list");
  });

  it("lists every other filter in + Filter, a row each, its choices opening under it, one at a time", async () => {
    const options = Array.from({ length: 40 }, (_, i) => ({ value: `${i}`, label: `Choice ${i}` }));
    await render(
      <FilterBar
        path="/list"
        values={{}}
        search={{ name: "q", label: "Search" }}
        filters={[
          { name: "many", label: "Many", options },
          { name: "few", label: "Few", options: options.slice(0, 2) },
        ]}
      />,
    );
    await page.getByRole("button", { name: staffVocabulary.filters.add }).click();
    const rows = [...document.querySelectorAll<HTMLDetailsElement>("[popover]:popover-open details")];
    expect(rows.map((row) => row.querySelector("summary")!.textContent)).toEqual(["Many", "Few"]);
    expect(rows.map((row) => row.open)).toEqual([false, false]);
    await page.getByText("Many", { exact: true }).click();
    // A long list is all there, the menu as tall as the window and scrolling as one.
    const list = rows[0].querySelector("ul")!;
    expect(list.scrollHeight).toBe(list.clientHeight);
    const box = document.querySelector<HTMLElement>("[popover]:popover-open")!;
    expect(box.scrollHeight).toBeGreaterThan(box.clientHeight);
    expect(box.getBoundingClientRect().height).toBeLessThanOrEqual(window.innerHeight);
    await page.getByText("Few", { exact: true }).click();
    expect(rows.map((row) => row.open)).toEqual([false, true]);
  });

  it("shows a searchable filter's choices only once something's typed, those that have it", async () => {
    await render(
      <FilterBar
        path="/list"
        values={{}}
        search={{ name: "q", label: "Search" }}
        filters={[
          {
            name: "event",
            label: "Event",
            searchable: true,
            options: [
              { value: "a", label: "Leeds social" },
              { value: "b", label: "Oxford talk" },
            ],
          },
        ]}
      />,
    );
    await page.getByRole("button", { name: staffVocabulary.filters.add }).click();
    await page.getByText("Event", { exact: true }).click();
    const list = document.querySelector<HTMLElement>("[popover]:popover-open ul")!;
    // Before anything's typed, only a choice made shows, and here none is.
    const shown = () => [...list.querySelectorAll("li")].map((li) => getComputedStyle(li).display !== "none");
    expect(shown()).toEqual([false, false]);
    const box = page.getByRole("searchbox", { name: staffVocabulary.filters.narrow });
    await box.fill("oxf");
    expect([...list.querySelectorAll("li")].map((li) => li.hidden)).toEqual([true, false]);
    expect(shown()).toEqual([false, true]);
    await box.fill("");
    expect(shown()).toEqual([false, false]);
  });

  it("shows a choice for before anything's typed until something is, then hides it", async () => {
    await render(
      <FilterBar
        path="/list"
        values={{}}
        search={{ name: "q", label: "Search" }}
        filters={[
          {
            name: "mp",
            label: "MP",
            searchable: true,
            options: [
              { value: "any", label: "Has any MP", untyped: true },
              { value: "7", label: "Mo Example" },
            ],
          },
        ]}
      />,
    );
    await page.getByRole("button", { name: staffVocabulary.filters.add }).click();
    await page.getByText("MP", { exact: true }).click();
    const list = document.querySelector<HTMLElement>("[popover]:popover-open ul")!;
    const shown = () => [...list.querySelectorAll("li")].map((li) => getComputedStyle(li).display !== "none");
    expect(shown()).toEqual([true, false]);
    await page.getByRole("searchbox", { name: staffVocabulary.filters.narrow }).fill("mo");
    expect(shown()).toEqual([false, true]);
  });

  it("takes a place in a small form, keeping the other filters, and says what it found and how far in its chip", async () => {
    const place: Filter = {
      name: "near",
      label: "Near",
      options: [{ value: "ls1", label: "Leeds" }],
      place: {
        within: "within",
        placeholder: "Postcode or town",
        distances: [
          { value: "5", label: "5 miles" },
          { value: "10", label: "10 miles" },
        ],
      },
    };
    const kind: Filter = { name: "kind", label: "Kind", repeat: true, options: [{ value: "a", label: "A" }] };
    const { rerender } = await render(
      <FilterBar
        path="/list"
        values={{ kind: ["a"], page: "2" }}
        search={{ name: "q", label: "Search" }}
        filters={[place, kind]}
      />,
    );
    await page.getByRole("button", { name: staffVocabulary.filters.add }).click();
    await page.getByText("Near", { exact: true }).click();
    const form = document.querySelector<HTMLFormElement>("[popover]:popover-open form")!;
    expect(form.getAttribute("action")).toBe("/list");
    expect([...new FormData(form)]).toEqual([
      ["kind", "a"],
      ["near", ""],
      ["within", "10"],
    ]);
    await userEvent.keyboard("{Escape}");
    await rerender(
      <FilterBar
        path="/list"
        values={{ near: "ls1", within: "5", kind: ["a"] }}
        search={{ name: "q", label: "Search" }}
        filters={[place, kind]}
      />,
    );
    await page.getByRole("button", { name: "Near: Leeds, 5 miles" }).click();
    const chipForm = document.querySelector<HTMLFormElement>("[popover]:popover-open form")!;
    expect([...new FormData(chipForm)]).toEqual([
      ["kind", "a"],
      ["near", "ls1"],
      ["within", "5"],
    ]);
    expect(document.querySelector("[popover]:popover-open a")!.getAttribute("href")).toBe("/list?kind=a");
    await userEvent.keyboard("{Escape}");
    // A distance it doesn't know is the middle one.
    await rerender(
      <FilterBar
        path="/list"
        values={{ near: "x", within: "7" }}
        search={{ name: "q", label: "Search" }}
        filters={[place]}
      />,
    );
    expect([...document.querySelectorAll("button")].map((b) => b.textContent)).toContain("Near: x, 10 miles");
  });
});

describe("FilterBar's menus", () => {
  it("close when the filters change, as they do once a choice is followed", async () => {
    const filters: Filter[] = [{ name: "kind", label: "Kind", options: [{ value: "a", label: "A" }] }];
    const bar = (values: Record<string, string>) => (
      <FilterBar path="/list" values={values} search={{ name: "q", label: "Search" }} filters={filters} />
    );
    const { rerender } = await render(bar({}));
    await page.getByRole("button", { name: staffVocabulary.filters.add }).click();
    expect(document.querySelector("[popover]:popover-open")).not.toBeNull();
    await rerender(bar({ kind: "a" }));
    expect(document.querySelector("[popover]:popover-open")).toBeNull();
  });
});

type Row = { name: string; count: number };
const rows: Row[] = [
  { name: "Ann", count: 3 },
  { name: "Bob", count: 0 },
];
const columns: ListColumn<Row>[] = [
  { key: "name", label: "Name", text: (r) => r.name, cell: (r) => r.name },
  { key: "count", label: "Count", short: true, className: "figure", text: (r) => r.count, cell: (r) => r.count },
  { key: "button", label: "", heading: <th key="button">Act</th>, cell: () => <button type="button">Go</button> },
];

describe("ListFrame", () => {
  const frame = (page: number, pages: number, download = true) => (
    <StaffPage as="div">
      <ListFrame
        count="250 rows"
        total={250}
        page={page}
        pages={pages}
        pageSize={2}
        href={(n) => `/list?page=${n}`}
        download={download ? (format) => `/list/download?format=${format}` : undefined}
        columns={columns}
        rows={rows}
        rowKey={(r) => r.name}
        empty="None."
      />
    </StaffPage>
  );

  it("says how many, which these are, and offers every one as CSV or JSON from a Download menu", async () => {
    await render(frame(6, 50));
    await expect.element(page.getByText("250 rows")).toBeVisible();
    await expect.element(page.getByText(staffVocabulary.lists.showing(11, 12), { exact: false })).toBeVisible();
    await page.getByRole("button", { name: staffVocabulary.lists.download }).click();
    const links = [...document.querySelectorAll<HTMLAnchorElement>("[popover]:popover-open a")];
    expect(links.map((a) => [a.textContent, a.getAttribute("href"), a.hasAttribute("download")])).toEqual([
      [staffVocabulary.lists.formats.csv, "/list/download?format=csv", true],
      [staffVocabulary.lists.formats.json, "/list/download?format=json", true],
    ]);
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByText(staffVocabulary.paging.range(11, 12, 250))).toBeVisible();
  });

  it("offers vCards too, for a list of people", async () => {
    await render(
      <ListFrame
        count="2 people"
        total={2}
        page={1}
        pages={1}
        pageSize={2}
        href={() => ""}
        download={(format) => `/people/download?format=${format}`}
        formats={["csv", "json", "vcf"]}
        columns={columns}
        rows={rows}
        rowKey={(r) => r.name}
        empty="None."
      />,
    );
    await page.getByRole("button", { name: staffVocabulary.lists.download }).click();
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.lists.formats.vcf }))
      .toHaveAttribute("href", "/people/download?format=vcf");
  });

  it("draws a striped table, a short column on one line, a column's own heading", async () => {
    await render(frame(1, 1));
    const cells = page.getByRole("row").all().slice(1);
    const [first, second] = cells.map((row) => getComputedStyle(row.element().querySelector("td")!).backgroundColor);
    expect(first).not.toBe(second);
    const count = page.getByRole("cell", { name: "3" }).element();
    expect(getComputedStyle(count).whiteSpace).toBe("nowrap");
    expect(count.className).toContain("figure");
    expect([...document.querySelectorAll("th")].map((th) => th.textContent)).toEqual(["Name", "Count", "Act"]);
  });

  it("links to the first, the last and the pages near this one, with a gap between", async () => {
    await render(frame(6, 50));
    const pages = page.getByRole("navigation", { name: staffVocabulary.paging.label });
    expect([...pages.element().querySelectorAll("li")].map((item) => item.textContent)).toEqual([
      "1",
      "…",
      "4",
      "5",
      "6",
      "7",
      "8",
      "…",
      "50",
    ]);
    await expect
      .element(pages.getByRole("link", { name: staffVocabulary.paging.page(50) }))
      .toHaveAttribute("href", "/list?page=50");
    await expect.element(pages.getByText("6", { exact: true })).toHaveAttribute("aria-current", "page");
    await expect
      .element(pages.getByRole("link", { name: staffVocabulary.paging.previous }))
      .toHaveAttribute("href", "/list?page=5");
    await expect
      .element(pages.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", "/list?page=7");
  });

  it("has no Previous on the first page, no Next on the last", async () => {
    const { rerender } = await render(frame(1, 3));
    await expect.element(page.getByRole("link", { name: staffVocabulary.paging.previous })).not.toBeInTheDocument();
    await rerender(frame(3, 3));
    await expect.element(page.getByRole("link", { name: staffVocabulary.paging.next })).not.toBeInTheDocument();
  });

  it("on one page, has no paging nor which these are; without downloads, no buttons", async () => {
    await render(frame(1, 1, false));
    await expect.element(page.getByRole("navigation")).not.toBeInTheDocument();
    await expect.element(page.getByText(staffVocabulary.lists.showing(1, 2), { exact: false })).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: staffVocabulary.lists.download })).not.toBeInTheDocument();
  });

  it("in a card whose title says how many, says which these are after the title, and has no bar of its own", async () => {
    const titled = (n: number, pages: number) => (
      <Card title={<ListTitle title="Rows (250)" page={n} pages={pages} pageSize={2} shown={rows.length} />} id="rows">
        <ListFrame
          total={250}
          page={n}
          pages={pages}
          pageSize={2}
          href={(p) => `/list?page=${p}`}
          columns={columns}
          rows={rows}
          rowKey={(r) => r.name}
          empty="None."
        />
      </Card>
    );
    const { container, rerender } = await render(titled(6, 50));
    await expect
      .element(page.getByRole("heading", { name: `Rows (250) ${staffVocabulary.lists.showing(11, 12)}` }))
      .toBeVisible();
    expect(container.querySelector("[class*=_bar_]")).toBeNull();
    // A list of one page says only the title.
    await rerender(titled(1, 1));
    await expect.element(page.getByRole("heading", { name: "Rows (250)", exact: true })).toBeVisible();
  });

  it("keeps its frame with nothing in it: how many, the headings, and one row saying so, with no downloads", async () => {
    const empty = (clear?: string) => (
      <ListFrame
        count="0 rows"
        total={0}
        page={1}
        pages={1}
        pageSize={2}
        href={() => ""}
        download={(format) => `/list/download?format=${format}`}
        actions={<button type="button">Mail these</button>}
        columns={columns}
        rows={[]}
        rowKey={(r) => r.name}
        empty="None."
        clear={clear}
      />
    );
    const { rerender } = await render(empty());
    await expect.element(page.getByText("0 rows")).toBeVisible();
    expect([...document.querySelectorAll("th")].map((th) => th.textContent)).toEqual(["Name", "Count", "Act"]);
    // The one row, across every column, its words grey.
    const cells = [...document.querySelectorAll("td")];
    expect(cells.map((cell) => [cell.textContent, cell.getAttribute("colspan")])).toEqual([["None.", "3"]]);
    const words = page.getByText("None.").element();
    expect(getComputedStyle(words).color).not.toBe(getComputedStyle(cells[0]).color);
    await expect.element(page.getByRole("button")).not.toBeInTheDocument();
    await expect.element(page.getByRole("link")).not.toBeInTheDocument();
    // Emptied by its filters, the row has the way to clear them.
    await rerender(empty("/list"));
    await expect
      .element(page.getByRole("table").getByRole("link", { name: staffVocabulary.resetFilters }))
      .toHaveAttribute("href", "/list");
  });

  it("is wider than the content's width, and on a phone says the page in place of the numbers", async () => {
    const { container } = await render(frame(6, 50));
    const content = container.querySelector("[data-density] > div") as HTMLElement;
    content.style.width = "2000px";
    expect(container.querySelector("table")!.getBoundingClientRect().width).toBeGreaterThan(88 * 16);
    await page.viewport(400, 800);
    try {
      await expect.element(page.getByText(staffVocabulary.paging.of(6, 50))).toBeVisible();
      expect(getComputedStyle(container.querySelector("ol")!).display).toBe("none");
    } finally {
      await page.viewport(1280, 800);
    }
  });
});

describe("ListTable", () => {
  it("is the rows alone, a cell per column", async () => {
    await render(<ListTable columns={columns} rows={rows} rowKey={(r) => r.name} />);
    await expect.element(page.getByRole("cell", { name: "Bob" })).toBeVisible();
    expect(document.querySelector("th")!.textContent).toBe("Name");
  });

  it("with no rows, is its headings alone, or with them one row of what it's given to say", async () => {
    const { rerender } = await render(<ListTable columns={columns} rows={[]} rowKey={(r) => r.name} />);
    expect(document.querySelectorAll("td")).toHaveLength(0);
    await rerender(<ListTable columns={columns} rows={[]} rowKey={(r) => r.name} none="Nobody." />);
    await expect.element(page.getByText("Nobody.")).toHaveAttribute("colspan", "3");
    // With rows, it's left out.
    await rerender(<ListTable columns={columns} rows={rows} rowKey={(r) => r.name} none="Nobody." />);
    await expect.element(page.getByText("Nobody.")).not.toBeInTheDocument();
  });

  it("keeps a column of words room for a few of them in a box too narrow for the table", async () => {
    const words = "Request to co-sign the letter on frontier AI risks";
    await render(
      <div style={{ width: 200 }}>
        <ListTable
          columns={[
            { key: "who", label: "Who", words: "name", cell: () => words },
            { key: "subject", label: "Subject", words: "line", cell: () => words },
            { key: "other", label: "Other", cell: () => words },
          ]}
          rows={[{ name: "Ann", count: 1 }]}
          rowKey={(r) => r.name}
        />
      </div>,
    );
    const widths = [...document.querySelectorAll("td")].map((cell) => cell.getBoundingClientRect().width);
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    expect(widths[0]).toBeGreaterThanOrEqual(9 * rem);
    expect(widths[1]).toBeGreaterThanOrEqual(13 * rem);
    // One that doesn't say is squeezed to its longest word.
    expect(widths[2]).toBeLessThan(9 * rem);
  });

  it("breaks a heading once, after its first word, when its column says so, however narrow the table", async () => {
    await render(
      <div style={{ width: 1 }}>
        <ListTable
          columns={[
            { key: "to", label: "Emails to them", breakOnce: true, cell: () => 1 },
            { key: "from", label: "Emails from them", cell: () => 2 },
          ]}
          rows={[{ name: "Ann", count: 1 }]}
          rowKey={(r) => r.name}
        />
      </div>,
    );
    const lines = (heading: Element) => {
      const range = document.createRange();
      range.selectNodeContents(heading);
      return new Set([...range.getClientRects()].map((box) => box.top)).size;
    };
    const [once, everyWord] = document.querySelectorAll("th");
    expect(once.textContent).toBe("Emails to them");
    expect(lines(once)).toBe(2);
    expect(lines(everyWord)).toBe(3);
  });
});

describe("Shortened", () => {
  it("shows the start and …, which unfolds the whole in its place, and folds it again; what follows stays", async () => {
    await render(
      <Shortened short="Please make the" whole="Please make the Millennium Dome into a giant pause button">
        <Tag>Postmark</Tag>
      </Shortened>,
    );
    const more = page.getByText("…", { exact: true });
    const whole = page.getByText("Please make the Millennium Dome into a giant pause button", { exact: true });
    await expect.element(more).toBeVisible();
    await expect.element(whole).not.toBeVisible();
    await more.click();
    await expect.element(whole).toBeVisible();
    await expect.element(more).not.toBeVisible();
    await expect.element(page.getByText("Postmark")).toBeVisible();
    await whole.click();
    await expect.element(more).toBeVisible();
    await expect.element(page.getByText("Postmark")).toBeVisible();
  });
});

describe("cutAtWord", () => {
  it.each([
    ["Please make the Millennium Dome into a giant pause button", 40, "Please make the Millennium Dome into a"],
    // A space just past the limit ends a word that fits whole.
    ["An import was held today", 19, "An import was held"],
    // One word longer than the limit is cut where it reaches it.
    ["Supercalifragilisticexpialidocious", 10, "Supercalif"],
  ])("cuts %s at %i characters to %s", (text, max, short) => {
    expect(cutAtWord(text, max)).toBe(short);
  });

  it("has nothing to cut from words that fit", () => {
    expect(cutAtWord("An import was held", 18)).toBeNull();
    expect(cutAtWord("", 40)).toBeNull();
  });
});

describe("When", () => {
  const at = new Date("2026-10-16T10:34:00Z");
  const words = () => [...document.querySelectorAll("time")].map((time) => time.textContent);

  it("says the day and the time, the day alone or the time alone, in London, and never breaks across lines", async () => {
    await render(
      <div style={{ width: 30 }}>
        <When at={at} />
        <When at={at} show="day" />
        <When at={at} show="day" unsaidYear="2026" />
        <When at={at} show="clock" />
      </div>,
    );
    // Summer time, an hour ahead of UTC.
    expect(words()).toEqual(["16 Oct 2026, 11:34", "16 Oct 2026", "16 Oct", "11:34"]);
    const times = [...document.querySelectorAll("time")];
    expect(times[0].dateTime).toBe("2026-10-16T10:34:00.000Z");
    for (const time of times) expect(time.getClientRects()).toHaveLength(1);
  });

  it("is in the zone and the way of the organisation whose page it's on, or in an event's own zone", async () => {
    await render(
      <OrganisationProvider organisation={ALLIANCE_ORGANISATION}>
        <When at={at} />
        <When at={at} timeZone="America/New_York" />
      </OrganisationProvider>,
    );
    expect(words()).toEqual(["Oct 16, 2026, 3:34 AM PT", "Oct 16, 2026, 6:34 AM EDT"]);
  });

  it("says a day with no time to it as that day, whatever the zone", async () => {
    await render(
      <OrganisationProvider organisation={ALLIANCE_ORGANISATION}>
        <When at="2026-10-16" />
      </OrganisationProvider>,
    );
    expect(words()).toEqual(["Oct 16, 2026"]);
    expect(document.querySelector("time")!.dateTime).toBe("2026-10-16");
  });
});

describe("NavFold", () => {
  it("folds the sidebar and unfolds it, on the staff pages' box and remembered in its cookie", async () => {
    // The cookie is for /staff, which the test's page isn't, so what's set is watched rather than read back.
    const set = vi.spyOn(document, "cookie", "set");
    await render(<NavFold />);
    const fold = page.getByRole("button", { name: shellCopy.nav.fold });
    await expect.element(fold).toHaveAttribute("aria-expanded", "true");
    await fold.click();
    expect(document.body.dataset.staffNav).toBe("folded");
    expect(set).toHaveBeenLastCalledWith(navFoldCookie(true));
    const unfold = page.getByRole("button", { name: shellCopy.nav.unfold });
    await expect.element(unfold).toHaveAttribute("aria-expanded", "false");
    await unfold.click();
    expect(document.body.dataset.staffNav).toBe("open");
    expect(set).toHaveBeenLastCalledWith(navFoldCookie(false));
    set.mockRestore();
  });

  it("starts folded when the page was drawn folded", async () => {
    document.body.dataset.staffNav = "folded";
    await render(<NavFold />);
    await expect.element(page.getByRole("button", { name: shellCopy.nav.unfold })).toBeVisible();
  });
});

describe("filterWords", () => {
  it("says the search and each filter on, by its choice's words, or as typed when it has none", () => {
    const filters: Filter[] = [
      { name: "kind", label: "Kind", repeat: true, options: [{ value: "a", label: "A" }] },
      { name: "near", label: "Near", options: [] },
    ];
    expect(filterWords(filters, { q: ["jo", "x"], kind: ["a", "b", "!a"], near: "LS1" }, "q")).toEqual([
      `${staffVocabulary.search}: jo`,
      `Kind: ${staffVocabulary.filters.anyOf(["A", "b"])}`,
      staffVocabulary.filters.notChip("Kind", "A"),
      "Near: LS1",
    ]);
  });

  it("says one that comes after another with it, its default too, and only while that one's on", () => {
    const filters: Filter[] = [
      { name: "campaign", label: "Campaign", options: [{ value: "c", label: "C" }] },
      {
        name: "wrote",
        label: "Campaign",
        after: "campaign",
        options: [
          { value: "", label: "Wrote" },
          { value: "no", label: "Didn't" },
        ],
      },
    ];
    expect(filterWords(filters, { campaign: "c" }, "q")).toEqual(["Campaign: C, Wrote"]);
    expect(filterWords(filters, { campaign: "c", wrote: "no" }, "q")).toEqual(["Campaign: C, Didn't"]);
    expect(filterWords(filters, { wrote: "no" }, "q")).toEqual([]);
  });
});

describe("filteredTitle", () => {
  it("is the list's title alone with no filter on, and with each one's words after it, cut short when long", () => {
    expect(filteredTitle("People", ["", ""])).toBe("People");
    expect(filteredTitle("People", ["", "Kind A", "Near LS1"])).toBe(
      staffVocabulary.filters.pageTitle("People", "Kind A, Near LS1"),
    );
    const long = filteredTitle("People", ["Kind ".padEnd(40, "a"), "Near ".padEnd(40, "b")]);
    expect(long).toBe(
      staffVocabulary.filters.pageTitle("People", `${"Kind ".padEnd(40, "a")}, ${"Near ".padEnd(17, "b")}…`),
    );
  });
});

describe("a searchable filter's chip", () => {
  it("has the box over its choices too", async () => {
    await render(
      <FilterBar
        path="/list"
        values={{ event: "a" }}
        search={{ name: "q", label: "Search" }}
        filters={[{ name: "event", label: "Event", searchable: true, options: [{ value: "a", label: "Leeds" }] }]}
      />,
    );
    await page.getByRole("button", { name: "Event: Leeds" }).click();
    expect(document.querySelector("[popover]:popover-open input[type=search]")).not.toBeNull();
  });
});

describe("NavFold on the server", () => {
  it("draws open, as the page's script folds it before it shows", () => {
    expect(renderToString(<NavFold />)).toContain(`aria-expanded="true"`);
  });
});

describe("FormPending", () => {
  it("marks its form pending while it submits", async () => {
    let finish = () => {};
    await render(
      <form action={() => new Promise<void>((done) => (finish = done))}>
        <FormPending />
        <button type="submit">Search</button>
      </form>,
    );
    const mark = () => document.querySelector("[data-pending]");
    expect(mark()).toBeNull();
    await page.getByRole("button", { name: "Search" }).click();
    await vi.waitFor(() => expect(mark()).not.toBeNull());
    finish();
    await vi.waitFor(() => expect(mark()).toBeNull());
  });
});

describe("Band", () => {
  it("is the title with its tag, what leads it, the facts with their lines under, and what's aside", async () => {
    await render(
      <Band title="A mailing" tag={<span>Sent</span>} lead={<span>map</span>} aside={<span>counts</span>}>
        <BandFact label="From" detail="Jo Example">
          jo@pauseai.uk
        </BandFact>
        <BandFact label="Ask">{null}</BandFact>
      </Band>,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: "A mailing" })).toBeVisible();
    for (const text of ["Sent", "map", "counts", "From", "jo@pauseai.uk", "Jo Example"]) {
      await expect.element(page.getByText(text, { exact: true })).toBeVisible();
    }
    // A fact with no value isn't there.
    await expect.element(page.getByText("Ask")).not.toBeInTheDocument();
  });

  // Where a fact's words are on the page.
  const box = (text: string) => page.getByText(text, { exact: true }).element().getBoundingClientRect();

  it("puts a fact's value that isn't words level with the words of the value beside it", async () => {
    await render(
      <Band title="A supporter">
        <BandFact label="Place" detail="from their postcode">
          Manchester
        </BandFact>
        <BandFact label="Activities" level>
          <span style={{ display: "block", fontSize: "12px", lineHeight: "14px" }}>lozenges</span>
        </BandFact>
      </Band>,
    );
    // Their middles level, the lozenges above the line under the value beside them.
    const middle = (text: string) => (box(text).top + box(text).bottom) / 2;
    expect(Math.abs(middle("lozenges") - middle("Manchester"))).toBeLessThan(1);
    expect(box("lozenges").bottom).toBeLessThan(box("from their postcode").top);
  });

  it("under 70rem wide, has what's aside beside the facts if they fit, and under them at the right if not", async () => {
    const band = (to: string) => (
      <div style={{ width: "40rem" }}>
        <Band title="A broadcast" aside={<span style={{ display: "block", width: "12rem" }}>counts</span>}>
          <BandFact label="From">hello@pauseai.uk</BandFact>
          <BandFact label="To" tall>
            {to}
          </BandFact>
        </Band>
      </div>
    );
    const view = await render(band("few"));
    expect(box("counts").left).toBeGreaterThan(box("few").right);
    await view.unmount();
    await render(band("many words, so many that what's aside can't fit beside them"));
    const aside = page.getByText("counts", { exact: true }).element();
    expect(box("counts").top).toBeGreaterThan(box("hello@pauseai.uk").bottom);
    expect(box("counts").right).toBe(aside.parentElement!.parentElement!.getBoundingClientRect().right);
  });

  it("from 70rem wide, has what's aside beside the facts, and a tall fact in a column of its own if they're short of room", async () => {
    await render(
      <div style={{ width: "80rem" }}>
        <Band title="A broadcast" aside={<span style={{ display: "block", width: "40rem" }}>counts</span>}>
          <BandFact label="From">hello@pauseai.uk</BandFact>
          <BandFact label="To" tall>
            <span style={{ display: "block", width: "20rem" }}>pills</span>
          </BandFact>
          <BandFact label="Started">17 Nov 2026</BandFact>
        </Band>
      </div>,
    );
    expect(box("counts").left).toBeGreaterThan(box("pills").right);
    expect(box("pills").left).toBeGreaterThan(box("hello@pauseai.uk").right);
    expect(box("17 Nov 2026").left).toBe(box("hello@pauseai.uk").left);
    expect(box("17 Nov 2026").top).toBeGreaterThan(box("hello@pauseai.uk").bottom);
  });

  it("shows a plain tag on it apart from the band and from white, as off it, and a coloured one in its colour", async () => {
    await render(
      <div data-density="compact">
        <Band
          title="A message"
          tag={
            <>
              <Tag>Sent</Tag>
              <Tag tone="green">Read</Tag>
            </>
          }
        >
          {null}
        </Band>
        <Tag>Alone</Tag>
      </div>,
    );
    const background = (element: Element) => getComputedStyle(element).backgroundColor;
    const band = page.getByRole("heading", { level: 1 }).element().closest("div")!.parentElement!.parentElement!;
    const plain = background(page.getByText("Sent", { exact: true }).element());
    expect(plain).not.toBe(background(band));
    expect(plain).not.toBe("rgb(255, 255, 255)");
    expect(background(page.getByText("Read", { exact: true }).element())).not.toBe(plain);
    // Off the band, a plain tag is the same colour.
    expect(background(page.getByText("Alone", { exact: true }).element())).toBe(plain);
  });
});

describe("Counts", () => {
  it("each leads to its own, the chosen one marked; a 0 grey, a problem red and an answer green", async () => {
    await render(
      <Counts
        counts={[
          { key: "sent", n: 1200, label: "sent", href: "/sent" },
          { key: "bounced", n: 3, label: "bounced", tone: "red", href: "/bounced", current: true },
          { key: "skipped", n: 0, label: "skipped" },
          { key: "answered", n: 5, label: "answered", tone: "green" },
          { key: "replied", n: 2, label: "replied", tone: "green" },
        ]}
      />,
    );
    await expect.element(page.getByRole("link", { name: "1,200 sent" })).toHaveAttribute("href", "/sent");
    await expect.element(page.getByRole("link", { name: "3 bounced" })).toHaveAttribute("aria-current", "true");
    await expect.element(page.getByRole("link", { name: "1,200 sent" })).not.toHaveAttribute("aria-current");
    const colour = (text: string) => getComputedStyle(page.getByText(text, { exact: true }).element()).color;
    expect(colour("3")).not.toBe(colour("1,200"));
    expect(colour("2")).not.toBe(colour("1,200"));
    expect(colour("5")).toBe(colour("2"));
    expect(colour("0")).not.toBe(colour("1,200"));
  });

  it("in a list's row, each opens its page with its own tab chosen", async () => {
    await render(<Counts small counts={countsOpening("/mailing", [{ key: "sent", n: 4, label: "sent" }])} />);
    await expect.element(page.getByRole("link", { name: "4 sent" })).toHaveAttribute("href", "/mailing?tab=sent");
  });
});

describe("Progress", () => {
  it("is its words over a bar of how far it's got, thicker when big; none to do counts as one", async () => {
    await render(
      <>
        <Progress value={2} max={4} tone="blue" label="Sent">
          2 of 4
        </Progress>
        <Progress value={0} max={0} tone="green" label="Answered" big>
          none
        </Progress>
      </>,
    );
    await expect.element(page.getByText("2 of 4")).toBeVisible();
    await expect.element(page.getByRole("progressbar", { name: "Sent" })).toHaveAttribute("value", "2");
    await expect.element(page.getByRole("progressbar", { name: "Answered" })).toHaveAttribute("max", "1");
    const height = (name: string) => page.getByRole("progressbar", { name }).element().getBoundingClientRect().height;
    expect(height("Answered")).toBeGreaterThan(height("Sent"));
  });
});

describe("DownloadMenu", () => {
  it("opens CSV and JSON of every row, or the formats it's given", async () => {
    const { rerender } = await render(<DownloadMenu download={(format) => `/x?format=${format}`} />);
    await page.getByRole("button", { name: staffVocabulary.lists.download }).click();
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.lists.formats.json }))
      .toHaveAttribute("href", "/x?format=json");
    await rerender(<DownloadMenu download={(format) => `/x?format=${format}`} formats={["vcf"]} />);
    await expect.element(page.getByRole("link", { name: staffVocabulary.lists.formats.vcf })).toBeInTheDocument();
    await expect.element(page.getByRole("link", { name: staffVocabulary.lists.formats.csv })).not.toBeInTheDocument();
  });
});

describe("CopyButton", () => {
  // The note's live region, there while empty, hidden then.
  const status = () => document.querySelector<HTMLElement>('[role="status"]')!;

  it("copies its text and says so a few seconds; its note stays till closed, and opens again at the next copy", async () => {
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await render(
      <CopyButton
        text="rfc822msgid:a@b"
        label="Copy"
        copied="Copied!"
        failed="Couldn't copy"
        close="Close"
        note="Paste it"
      />,
    );
    expect(getComputedStyle(status()).display).toBe("none");
    await page.getByRole("button", { name: "Copy" }).click();
    expect(write).toHaveBeenCalledWith("rfc822msgid:a@b");
    await expect.element(page.getByRole("button", { name: "Copied!" })).toBeVisible();
    await expect.poll(() => status().textContent).toContain("Paste it");
    expect(getComputedStyle(status()).display).toBe("block");
    // The button goes back to its label; the note stays.
    await expect.element(page.getByRole("button", { name: "Copy" }), { timeout: 6000 }).toBeVisible();
    expect(status().textContent).toContain("Paste it");
    await page.getByRole("button", { name: "Close" }).click();
    expect(status().textContent).toBe("");
    await page.getByRole("button", { name: "Copy" }).click();
    await expect.poll(() => status().textContent).toContain("Paste it");
    write.mockRestore();
  });

  it("with no note, nothing under it; and as it was when the clipboard refuses", async () => {
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const { rerender } = await render(
      <CopyButton text="x" label="Copy" copied="Copied!" failed="Couldn't copy" close="Close" />,
    );
    await page.getByRole("button", { name: "Copy" }).click();
    await expect.element(page.getByRole("button", { name: "Copied!" })).toBeVisible();
    expect(getComputedStyle(status()).display).toBe("none");
    write.mockRejectedValue(new Error("denied"));
    await rerender(
      <CopyButton key="again" text="x" label="Copy" copied="Copied!" failed="Couldn't copy" close="Close" />,
    );
    await page.getByRole("button", { name: "Copy" }).click();
    expect(write).toHaveBeenCalledTimes(2);
    expect(page.getByRole("button", { name: "Copied!" }).all()).toHaveLength(0);
    // It says it couldn't, then goes back to its label.
    await expect.element(page.getByRole("button", { name: "Couldn't copy" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Copy" }), { timeout: 6000 }).toBeVisible();
    write.mockRestore();
  });
});

describe("Column", () => {
  it("stacks its cards beside a record, each card with no span of its own", async () => {
    await render(
      <Grid>
        <Card span={4}>Record</Card>
        <Column span={2}>
          <Card>First</Card>
          <Card>Second</Card>
        </Column>
      </Grid>,
    );
    const top = (text: string) => page.getByText(text).element().getBoundingClientRect().top;
    expect(top("Second")).toBeGreaterThan(top("First"));
  });
});

describe("Empty", () => {
  it("is a grey line with no space of its own, or sits in a line with other things", async () => {
    await render(
      <StaffPage as="div">
        <Empty>No letters.</Empty>
        <p>
          History <Empty inline>Nothing yet.</Empty>
        </p>
      </StaffPage>,
    );
    const line = page.getByText("No letters.").element();
    expect(line.tagName).toBe("P");
    expect(getComputedStyle(line).marginTop).toBe("0px");
    expect(getComputedStyle(line).marginBottom).toBe("0px");
    const inline = page.getByText("Nothing yet.").element();
    expect(inline.tagName).toBe("SPAN");
    // Both the same grey, quieter than the words around them.
    expect(getComputedStyle(inline).color).toBe(getComputedStyle(line).color);
    expect(getComputedStyle(inline).color).not.toBe(getComputedStyle(inline.parentElement!).color);
  });
});

describe("Rows", () => {
  it("rules each row from the last, its second line quieter, and lines up what leads and ends the rows", async () => {
    await page.viewport(1280, 800);
    await render(
      <StaffPage as="div">
        <div style={{ width: 320 }}>
          <Rows label="Events">
            <Row lead="16 Oct 2026" second="Exampleton · 9 going" end={<button type="button">Edit</button>}>
              Breakfast with the example organisers
            </Row>
            <Row lead="7 Nov 2026" second="Online" end={<button type="button">Change it</button>}>
              Meet-up
            </Row>
            <Row>Only a main line</Row>
          </Rows>
        </div>
      </StaffPage>,
    );
    const rows = page.getByRole("list", { name: "Events" }).getByRole("listitem").elements();
    expect(rows).toHaveLength(3);
    expect(getComputedStyle(rows[0]).borderTopWidth).toBe("0px");
    expect(getComputedStyle(rows[1]).borderTopWidth).toBe("1px");
    const box = (text: string) => page.getByText(text).element().getBoundingClientRect();
    // The dates start level, and the main lines after them, though the dates' lengths differ.
    expect(box("7 Nov 2026").left).toBe(box("16 Oct 2026").left);
    expect(box("Meet-up").left).toBe(box("Breakfast with the example organisers").left);
    expect(box("Meet-up").left).toBeGreaterThan(box("16 Oct 2026").left + 60);
    // A date stays on one line while the words beside it wrap.
    expect(box("16 Oct 2026").height).toBeLessThan(box("Breakfast with the example organisers").height);
    // The second line is under the main one, smaller and grey.
    const second = page.getByText("Online").element();
    expect(box("Online").top).toBeGreaterThanOrEqual(box("Meet-up").bottom);
    expect(parseFloat(getComputedStyle(second).fontSize)).toBeLessThan(
      parseFloat(getComputedStyle(page.getByText("Meet-up").element()).fontSize),
    );
    // What ends the rows ends at the same edge, the list's.
    const edit = page.getByRole("button", { name: "Edit" }).element().getBoundingClientRect();
    const change = page.getByRole("button", { name: "Change it" }).element().getBoundingClientRect();
    expect(Math.round(edit.right)).toBeLessThanOrEqual(Math.round(change.right));
    expect(Math.round(change.right)).toBe(Math.round(rows[1].getBoundingClientRect().right));
    // A row of one line has nothing before or after it.
    expect(rows[2].children).toHaveLength(1);
    // On a phone, what leads a row is over its words, which start where it does; what ends it stays beside both.
    await page.viewport(400, 800);
    try {
      expect(box("Meet-up").left).toBe(box("7 Nov 2026").left);
      expect(box("Meet-up").top).toBeGreaterThanOrEqual(box("7 Nov 2026").bottom);
      const button = page.getByRole("button", { name: "Change it" }).element().getBoundingClientRect();
      expect(button.left).toBeGreaterThan(box("Meet-up").right);
      expect(button.top).toBeLessThan(box("Online").bottom);
    } finally {
      await page.viewport(1280, 800);
    }
  });
});

describe("MenuSelect", () => {
  it("sends nothing till a choice is picked from its menu, then that one, named in its box", async () => {
    const options = [
      { value: "a", label: "Apples" },
      { value: "p", label: "Pears", group: { label: "Fruit", icon: null } },
    ];
    const { container } = await render(
      <form>
        <MenuSelect id="fruit" name="fruit" label="Fruit" placeholder="Choose…" options={options} />
      </form>,
    );
    const sent = () => new FormData(container.querySelector("form")!).get("fruit");
    expect(sent()).toBe("");
    await page.getByRole("button", { name: "Fruit: Choose…" }).click();
    await page.getByRole("button", { name: "Apples" }).click();
    expect(sent()).toBe("a");
    await page.getByRole("button", { name: "Fruit: Apples" }).click();
    await expect.element(page.getByRole("button", { name: "Apples" })).toHaveAttribute("aria-current", "true");
    await page.getByRole("button", { name: "Pears, Fruit" }).click();
    expect(sent()).toBe("p");
    await expect.element(page.getByRole("button", { name: "Fruit: Pears, Fruit" })).toBeVisible();
  });

  it("shows the choice its page keeps, each choice's facts, one at its foot under a rule, and can't open disabled", async () => {
    const options = [{ value: "a", label: "Apples", facts: ["Picked 3 Nov", "Kent"] }];
    const picked = vi.fn();
    const { container, rerender } = await render(
      <MenuSelect
        id="fruit"
        label="Fruit"
        placeholder="Choose…"
        options={options}
        last={{ value: "new", label: "Something new" }}
        value="new"
        onChange={picked}
      />,
    );
    // No form field without a name.
    expect(container.querySelector("input")).toBeNull();
    await page.getByRole("button", { name: "Fruit: Something new" }).click();
    await expect.element(page.getByRole("button", { name: "Apples" })).toHaveAccessibleDescription("Picked 3 Nov Kent");
    expect(container.querySelector("hr + ul")!.textContent).toBe("Something new");
    await page.getByRole("button", { name: "Apples" }).click();
    expect(picked).toHaveBeenCalledWith("a");
    // The page hasn't taken it, so the box still says its choice.
    await expect.element(page.getByRole("button", { name: "Fruit: Something new" })).toBeVisible();
    await rerender(<MenuSelect id="fruit" label="Fruit" placeholder="Choose…" options={options} value="a" disabled />);
    await expect.element(page.getByRole("button", { name: "Fruit: Apples" })).toBeDisabled();
  });
});

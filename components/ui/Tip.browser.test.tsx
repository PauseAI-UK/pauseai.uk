import { describe, expect, it, vi } from "vitest";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { act, Suspense } from "react";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { Tip } from "./Bubble";
import { tipOf } from "@/tests/browser/tip";

/** A pointer's event of `type` on `element`, by `pointerType`, from outside it. */
const pointer = (element: Element, type: string, pointerType: string) =>
  element.dispatchEvent(
    new PointerEvent(type, { pointerType, bubbles: type !== "pointerenter" && type !== "pointerleave" }),
  );

/** Waits `ms`, longer than a tip waits to show, to see that it hasn't. */
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

describe("Tip", () => {
  it("describes its element with its words, at the foot of the page, without adding anything beside it", async () => {
    const { container } = await render(
      <p>
        <Tip words="Remove place">
          <button type="button" aria-label="Remove place">
            ×
          </button>
        </Tip>
        <span>After</span>
      </p>,
    );
    const button = page.getByRole("button", { name: "Remove place" });
    await expect.element(button).toHaveAccessibleDescription("Remove place");
    expect(tipOf(button.element())).toBe("Remove place");
    // Nothing but the button in its paragraph, so the words after it are its next sibling.
    expect(button.element().nextElementSibling!.textContent).toBe("After");
    expect(container.querySelector("[role=tooltip]")).toBeNull();
    // A button stays as it is in the order of the keys.
    expect(button.element().getAttribute("tabindex")).toBeNull();
  });

  it("waits for an element a server's page sends before its code has come, as a lazy one with no props yet", async () => {
    const element = (
      <button type="button" aria-label="Remove place">
        ×
      </button>
    );
    // As React's Flight client hands one over: its promise, which `use` waits for.
    const coming = { $$typeof: Symbol.for("react.lazy"), _payload: Promise.resolve(element), _init: () => element };
    await render(
      <Suspense fallback={<p>Waiting</p>}>
        <Tip words="Remove place">{coming as unknown as typeof element}</Tip>
      </Suspense>,
    );
    await expect
      .element(page.getByRole("button", { name: "Remove place" }))
      .toHaveAccessibleDescription("Remove place");
  });

  it("shows once a mouse moved over it rests there, not as it passes, and goes as the mouse leaves", async () => {
    // A tip hidden is out of the accessible tree, so it's found by its role in the page itself.
    await render(
      <>
        <Tip words="Who it is for">
          <button type="button">Mark</button>
        </Tip>
        <p>Elsewhere</p>
      </>,
    );
    const button = page.getByRole("button", { name: "Mark" });
    const isOpen = () => document.querySelector("[role=tooltip]")!.matches(":popover-open");
    // Passing over, it stays hidden.
    pointer(button.element(), "pointermove", "mouse");
    pointer(button.element(), "pointerleave", "mouse");
    await wait(400);
    expect(isOpen()).toBe(false);
    // Coming under a mouse that hasn't moved, as the page changes, it stays hidden: that sends no move.
    pointer(button.element(), "pointerenter", "mouse");
    await wait(400);
    expect(isOpen()).toBe(false);
    // A touch passing over doesn't count as a mouse, and a tap on a button does the button's own thing.
    pointer(button.element(), "pointermove", "touch");
    pointer(button.element(), "pointerleave", "touch");
    pointer(button.element(), "pointerup", "touch");
    await wait(400);
    expect(isOpen()).toBe(false);
    // Resting on it shows it, moving on within it keeps it, and leaving hides it.
    await userEvent.hover(button);
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    pointer(button.element(), "pointermove", "mouse");
    expect(isOpen()).toBe(true);
    await userEvent.hover(page.getByText("Elsewhere"));
    await vi.waitFor(() => expect(isOpen()).toBe(false));
    // A press goes with it.
    await userEvent.hover(button);
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    pointer(button.element(), "pointerdown", "mouse");
    expect(isOpen()).toBe(false);
  });

  it("shows words cut short only while they're cut, its element's own or those in it it names", async () => {
    const cut = {
      display: "block",
      width: 60,
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    } as const;
    await render(
      <>
        <Tip words="A name far too long for its room" cut>
          <span style={cut}>A name far too long for its room</span>
        </Tip>
        <Tip words="Short" cut>
          <span style={cut}>Short</span>
        </Tip>
        <Tip words="jo.longname@pauseai.uk" cut=".label">
          <a href="/me">
            <span className="label" style={cut}>
              jo.longname@pauseai.uk
            </span>
          </a>
        </Tip>
      </>,
    );
    const tips = () => [...document.querySelectorAll("[role=tooltip]")].map((tip) => tip.matches(":popover-open"));
    await userEvent.hover(page.getByText("A name far too long for its room").first());
    await vi.waitFor(() => expect(tips()).toEqual([true, false, false]));
    await userEvent.hover(page.getByText("Short").first());
    await wait(400);
    expect(tips()).toEqual([false, false, false]);
    await userEvent.hover(page.getByText("jo.longname@pauseai.uk").first());
    await vi.waitFor(() => expect(tips()).toEqual([false, false, true]));
  });

  it("shows while the keyboard's focus is on it, or in it, and goes with the focus or at Escape", async () => {
    await render(
      <>
        <button type="button">Before</button>
        <Tip words="The whole title">
          <span>
            <a href="#ask">A long title</a>
          </span>
        </Tip>
      </>,
    );
    const isOpen = () => document.querySelector("[role=tooltip]")!.matches(":popover-open");
    // Focus from a click isn't the keyboard's.
    await page.getByRole("button", { name: "Before" }).click();
    expect(isOpen()).toBe(false);
    await userEvent.tab();
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    // Shown, it isn't shown again; a key but Escape leaves it.
    (page.getByRole("link").element() as HTMLElement).focus();
    await userEvent.keyboard("a");
    expect(isOpen()).toBe(true);
    await userEvent.keyboard("{Escape}");
    expect(isOpen()).toBe(false);
    // Hidden, leaving hides nothing more.
    await userEvent.tab({ shift: true });
    expect(isOpen()).toBe(false);
  });

  it("makes a plain mark take the focus and a tap, which a tap elsewhere hides, keeping a name its element points to", async () => {
    await render(
      <>
        <Tip words="Only those who signed" plain>
          <span style={{ anchorName: "--own-menu" }}>Some</span>
        </Tip>
        <p>Elsewhere</p>
      </>,
    );
    const mark = page.getByText("Some").element() as HTMLElement;
    const isOpen = () => document.querySelector("[role=tooltip]")!.matches(":popover-open");
    expect(mark.tabIndex).toBe(0);
    expect(mark.style.getPropertyValue("anchor-name")).toMatch(/^--own-menu, --tip-/);
    pointer(mark, "pointerup", "touch");
    expect(isOpen()).toBe(true);
    // Tapped again, shown, it stays as it is.
    pointer(mark, "pointerup", "touch");
    expect(isOpen()).toBe(true);
    // A touch on it again leaves it shown.
    pointer(mark, "pointerdown", "touch");
    expect(isOpen()).toBe(true);
    // A mouse's release does nothing; a tap elsewhere hides it.
    pointer(mark, "pointerup", "mouse");
    pointer(page.getByText("Elsewhere").element(), "pointerdown", "touch");
    expect(isOpen()).toBe(false);
  });

  it("leaves an element's own place in the order of the keys, and goes quietly with an element that has the focus", async () => {
    const { unmount } = await render(
      <Tip words="Drag it in">
        <span role="button" tabIndex={0}>
          Name
        </span>
      </Tip>,
    );
    const lozenge = page.getByRole("button", { name: "Name" });
    expect((lozenge.element() as HTMLElement).tabIndex).toBe(0);
    await userEvent.tab();
    await vi.waitFor(() => expect(document.querySelector("[role=tooltip]")!.matches(":popover-open")).toBe(true));
    await unmount();
    expect(document.querySelector("[role=tooltip]")).toBeNull();
  });

  it("is drawn on the server without its bubble, which it adds once the page is in the browser", async () => {
    const tipped = (
      <Tip words="Remove place">
        <button type="button">×</button>
      </Tip>
    );
    const html = renderToString(tipped);
    expect(html).not.toContain("Remove place");
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    const root = await act(async () => hydrateRoot(host, tipped));
    expect(document.querySelector("[role=tooltip]")!.textContent).toBe("Remove place");
    await act(async () => root.unmount());
    host.remove();
  });
});

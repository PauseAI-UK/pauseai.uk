import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { tipOf } from "@/tests/browser/tip";
import Pills from "./Pills";

const LONG = "Event: March Against AI Extinction, 21 Nov 2026";

describe("Pills", () => {
  it("cuts a long one, all of it in its tip, and leaves a short one alone", async () => {
    await render(
      <Pills
        label="Who"
        pills={[
          { words: LONG, not: false },
          { words: "Tag: Volunteer", not: false },
        ]}
      />,
    );
    const pills = page.getByRole("list", { name: "Who" }).getByRole("listitem");
    await expect.element(pills.first()).toBeVisible();
    // The long one is cut, its whole words its tip, and takes the focus for it; the short one has none.
    const words = pills.first().element().querySelector("span")!;
    expect(words.scrollWidth).toBeGreaterThan(words.clientWidth);
    await expect.poll(() => tipOf(words)).toBe(LONG);
    expect(words.getAttribute("tabindex")).toBe("0");
    expect(pills.nth(1).element().querySelector("[aria-describedby]")).toBeNull();
  });

  it("marks one that leaves out, its circle struck through before its words", async () => {
    await render(
      <Pills
        label="Who"
        pills={[
          { words: "Nation: Wales", not: false },
          { words: "Tag: not Volunteer", not: true },
        ]}
      />,
    );
    const pills = page.getByRole("list", { name: "Who" }).getByRole("listitem");
    await expect.element(pills.nth(1)).toHaveAttribute("data-not");
    expect(pills.nth(1).element().querySelector("svg")).not.toBeNull();
    expect(pills.first().element().hasAttribute("data-not")).toBe(false);
    expect(pills.first().element().querySelector("svg")).toBeNull();
  });
});

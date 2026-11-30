import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { MailingChoice } from "@/lib/mailings/fields";
import ConditionMenu from "./ConditionMenu";
import { mailingsCopy } from "./copy";

const copy = mailingsCopy.mailingEditor;

/** An ask's answers, a group of two, and a long one of one, whose name wraps in the box. */
const conditions: MailingChoice[] = [
  { id: "frontier-ai-letter:signed", label: "signed", covers: 3, group: "Frontier AI letter", option: "Signed" },
  { id: "frontier-ai-letter:declined", label: "declined", covers: 1, group: "Frontier AI letter", option: "Declined" },
  {
    id: "controlai-letter:signed",
    label: "signed ControlAI's letter to the Prime Minister in support of the Artificial Superintelligence Bill",
    covers: 2,
    group: "ControlAI's letter to the Prime Minister in support of the Artificial Superintelligence Bill",
    option: "Signed",
  },
];

/** The menu, its button at the left or right of a desktop's window, or a phone's, opened on its group of two. */
async function opened(at: "left" | "right", width = 1280) {
  await page.viewport(width, 800);
  await render(
    <div style={{ display: "flex", justifyContent: at === "left" ? "flex-start" : "flex-end", width: "100%" }}>
      <ConditionMenu not={false} conditions={conditions} choose={vi.fn()} />
    </div>,
  );
  const button = page.getByRole("button", { name: copy.addOnlyFor });
  await button.click();
  await page.getByRole("menuitem", { name: /^Frontier AI letter/ }).click();
  await expect.element(page.getByRole("menuitem", { name: /^Declined/ })).toBeVisible();
  const box = (element: Element) => element.getBoundingClientRect();
  const groups = page.getByText(copy.onlyTitle).element().parentElement!;
  // The group's name heads its choices, first in the menu, and is its row too.
  const choices = page.getByText("Frontier AI letter", { exact: true }).first().element().parentElement!;
  return { button: box(button.element()), groups: box(groups), choices: box(choices) };
}

describe("ConditionMenu", () => {
  it("reaches right from a button with room for both boxes to its right, its choices to its right", async () => {
    const { button, groups, choices } = await opened("left");
    expect(groups.left).toBeGreaterThanOrEqual(button.left - 1);
    expect(choices.left).toBeGreaterThan(groups.right - 1);
  });

  it("reaches left from a button at the window's right, its choices to its left", async () => {
    const { button, groups, choices } = await opened("right");
    expect(groups.right).toBeLessThanOrEqual(button.right + 1);
    expect(choices.right).toBeLessThan(groups.left + 1);
  });

  it("reaches left on a phone, where neither way fits, so its choices are the box on screen", async () => {
    const { choices, groups } = await opened("left", 390);
    expect(choices.right).toBeLessThan(groups.left + 1);
    expect(choices.left).toBeGreaterThanOrEqual(-1);
  });

  it("wraps a long name in its box rather than widening it", async () => {
    await opened("left");
    const box = page.getByText(copy.onlyTitle).element().parentElement!;
    expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  });
});

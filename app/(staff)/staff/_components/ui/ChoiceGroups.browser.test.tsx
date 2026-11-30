import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import ChoiceGroups, { ChoiceGroup, LoneChoice } from "./ChoiceGroups";

describe("ChoiceGroups", () => {
  it("opens a group's choices under its row, and closes them as another opens, telling of each", async () => {
    const toggled = vi.fn();
    await render(
      <ChoiceGroups heading="Everyone except…">
        <ChoiceGroup name="example" label="Nation" detail="2 to choose from" onToggle={toggled}>
          <p>Wales</p>
        </ChoiceGroup>
        <ChoiceGroup name="example" label="Party">
          <p>Example Party</p>
        </ChoiceGroup>
      </ChoiceGroups>,
    );
    await expect.element(page.getByText("Everyone except…")).toBeVisible();
    await expect.element(page.getByText("2 to choose from")).toBeVisible();
    await expect.element(page.getByText("Wales")).not.toBeVisible();
    await page.getByText("Nation").click();
    await expect.element(page.getByText("Wales")).toBeVisible();
    await expect.poll(() => toggled.mock.calls.length).toBe(1);
    await page.getByText("Party").click();
    await expect.element(page.getByText("Example Party")).toBeVisible();
    await expect.element(page.getByText("Wales")).not.toBeVisible();
    await expect.poll(() => toggled.mock.calls.length).toBe(2);
  });

  it("takes the focus to a row pressed, or with keepFocus leaves it where it was", async () => {
    await render(
      <ChoiceGroups>
        <input aria-label="Elsewhere" />
        <ChoiceGroup name="example" label="Nation">
          <p>Wales</p>
        </ChoiceGroup>
        <ChoiceGroup name="example" label="Party" keepFocus>
          <p>Example Party</p>
        </ChoiceGroup>
      </ChoiceGroups>,
    );
    const elsewhere = page.getByRole("textbox", { name: "Elsewhere" }).element() as HTMLElement;
    elsewhere.focus();
    await page.getByText("Party").click();
    await expect.element(page.getByText("Example Party")).toBeVisible();
    expect(document.activeElement).toBe(elsewhere);
    await page.getByText("Nation").click();
    await expect.element(page.getByText("Wales")).toBeVisible();
    expect(document.activeElement).not.toBe(elsewhere);
  });

  it("has a group of one as a button in a group's place, with or without something said of it", async () => {
    const chosen = vi.fn();
    await render(
      <ChoiceGroups>
        <LoneChoice label="have an MP" detail="212 recipients" onClick={chosen} />
        <LoneChoice label="have a name" />
      </ChoiceGroups>,
    );
    await expect.element(page.getByRole("button", { name: "have an MP 212 recipients" })).toBeVisible();
    await page.getByRole("button", { name: "have a name", exact: true }).click();
    expect(chosen).not.toHaveBeenCalled();
    await page.getByRole("button", { name: /^have an MP/ }).click();
    expect(chosen).toHaveBeenCalledOnce();
  });
});

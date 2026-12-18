import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import FreezeCountryField from "./FreezeCountryField";

const COUNTRIES = ["United States", "United Kingdom", "Côte d’Ivoire"];

/** The field, holding which country is chosen, in a form that says when it's sent, with a field after it to go on to. */
function Field({
  onChoose = () => {},
  onSubmit = () => {},
}: {
  onChoose?: (index: number) => void;
  onSubmit?: () => void;
}) {
  const [chosen, setChosen] = useState(0);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <FreezeCountryField
        label="Country"
        hint="Type to search, or pick from the list."
        none="No country by that name."
        options={COUNTRIES}
        chosen={chosen}
        onChoose={(index) => {
          setChosen(index);
          onChoose(index);
        }}
      />
      <button type="submit">Send</button>
    </form>
  );
}

const box = () => page.getByRole("combobox", { name: "Country" });
const options = () => [...document.querySelectorAll('[role="option"]')].map((option) => option.textContent);
/** The option the arrow keys are on, as the box tells a screen reader. */
const active = () => document.getElementById(box().element().getAttribute("aria-activedescendant")!)?.textContent;

describe("FreezeCountryField", () => {
  it("shows the country chosen, with its hint, and no list until it's asked for", async () => {
    await render(<Field />);
    await expect.element(box()).toHaveValue("United States");
    await expect.element(box()).toHaveAccessibleDescription("Type to search, or pick from the list.");
    await expect.element(box()).toHaveAttribute("aria-expanded", "false");
    expect(page.getByRole("listbox").query()).toBeNull();
    expect(box().element().hasAttribute("aria-activedescendant")).toBe(false);
  });

  it("empties to search when it's clicked, the country chosen greyed in it, and lists every country, the one chosen marked", async () => {
    await render(<Field />);
    await box().click();
    await expect.element(page.getByRole("listbox", { name: "Country" })).toBeVisible();
    await expect.element(box()).toHaveValue("");
    await expect.element(box()).toHaveAttribute("placeholder", "United States");
    expect(options()).toEqual(COUNTRIES);
    await expect.element(page.getByRole("option", { name: "United States" })).toHaveAttribute("aria-selected", "true");
    await expect
      .element(page.getByRole("option", { name: "United Kingdom" }))
      .toHaveAttribute("aria-selected", "false");
    expect(active()).toBe("United States");
  });

  it("lists the countries a word of whose name starts with what's typed, whatever its case or accents", async () => {
    await render(<Field />);
    await box().fill("KING");
    await expect.element(page.getByRole("option", { name: "United Kingdom" })).toBeVisible();
    expect(options()).toEqual(["United Kingdom"]);
    await box().fill("united");
    expect(options()).toEqual(["United States", "United Kingdom"]);
    await box().fill("cote d");
    expect(options()).toEqual(["Côte d’Ivoire"]);
    // In the middle of a word finds nothing.
    await box().fill("nited");
    expect(options()).toEqual([]);
    await expect.element(page.getByText("No country by that name.")).toBeVisible();
    expect(box().element().hasAttribute("aria-activedescendant")).toBe(false);
  });

  it("keeps what's typed when the box is clicked again while its list is open", async () => {
    await render(<Field />);
    await box().fill("king");
    await box().click();
    await expect.element(box()).toHaveValue("king");
    expect(options()).toEqual(["United Kingdom"]);
  });

  it("chooses a country by a click, and shows it", async () => {
    const onChoose = vi.fn();
    await render(<Field onChoose={onChoose} />);
    await box().fill("uni");
    await page.getByRole("option", { name: "United Kingdom" }).click();
    expect(onChoose).toHaveBeenCalledWith(1);
    await expect.element(box()).toHaveValue("United Kingdom");
    expect(page.getByRole("listbox").query()).toBeNull();
    // Opened again, the arrow keys start on it.
    await box().click();
    await expect.poll(active).toBe("United Kingdom");
  });

  it("moves through the list with the arrow keys, no further than its ends, and chooses with Enter, which doesn't send the form", async () => {
    const onChoose = vi.fn();
    const onSubmit = vi.fn();
    await render(<Field onChoose={onChoose} onSubmit={onSubmit} />);
    await box().click();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    await expect.poll(active).toBe("Côte d’Ivoire");
    await userEvent.keyboard("{ArrowUp}");
    await expect.poll(active).toBe("United Kingdom");
    await userEvent.keyboard("{ArrowUp}{ArrowUp}");
    await expect.poll(active).toBe("United States");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await expect.element(box()).toHaveValue("United Kingdom");
    expect(onChoose).toHaveBeenCalledWith(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("closes with Escape, as it was, and then lists again with the down arrow or a click, and sends the form with Enter", async () => {
    const onChoose = vi.fn();
    const onSubmit = vi.fn();
    await render(<Field onChoose={onChoose} onSubmit={onSubmit} />);
    await box().fill("zz");
    // Nothing matches, so Enter chooses nothing, and still doesn't send the form.
    await userEvent.keyboard("{Enter}");
    await expect.element(page.getByText("No country by that name.")).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    await expect.element(box()).toHaveValue("United States");
    expect(page.getByRole("listbox").query()).toBeNull();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(page.getByRole("listbox")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await box().click();
    await expect.element(page.getByRole("listbox")).toBeVisible();
    await userEvent.keyboard("{Escape}{Enter}");
    await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it("goes back to the country chosen when the box is left without choosing", async () => {
    await render(<Field />);
    await box().fill("king");
    await expect.element(page.getByRole("option", { name: "United Kingdom" })).toBeVisible();
    await userEvent.keyboard("{Tab}");
    await expect.element(page.getByRole("button", { name: "Send" })).toHaveFocus();
    await expect.element(box()).toHaveValue("United States");
    expect(page.getByRole("listbox").query()).toBeNull();
  });
});

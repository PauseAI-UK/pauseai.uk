import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { freezeCityCopy as copy } from "@/lib/content/safeai-us/march";
import type { OfferedCity } from "@/lib/supporters/cities";
import FreezeCityField, { type FindCities } from "./FreezeCityField";
import { exampleCities, exampleCountries, findExampleCities } from "./FreezeCityField.examples";

const [berlin, hamburg, cologne] = exampleCities;
const germany = exampleCountries[1];

/** The field, in Germany, holding the city picked, in a form that says when it's sent. */
function Field({
  find = findExampleCities,
  start = null,
  problem = null,
  onPick = () => {},
  onSubmit = () => {},
}: {
  find?: FindCities;
  start?: OfferedCity | null;
  problem?: string | null;
  onPick?: (city: OfferedCity | null) => void;
  onSubmit?: () => void;
}) {
  const [picked, setPicked] = useState(start);
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <FreezeCityField
        country={germany}
        picked={picked}
        onPick={(city) => {
          setPicked(city);
          onPick(city);
        }}
        find={find}
        problem={problem}
        box={input}
      />
      <button type="submit">Send</button>
    </form>
  );
}

const box = () => page.getByRole("combobox", { name: copy.label });
const options = () => [...document.querySelectorAll('[role="option"]')].map((option) => option.textContent);
const change = () => page.getByRole("button", { name: copy.change });

describe("FreezeCityField", () => {
  it("starts empty, saying which country's cities it takes, with its hint, no list and no mark that it has one", async () => {
    const find = vi.fn(findExampleCities);
    await render(<Field find={find} />);
    await expect.element(box()).toHaveValue("");
    await expect.element(box()).toHaveAttribute("placeholder", copy.placeholder("Germany"));
    await expect.element(box()).toHaveAccessibleDescription(copy.hint);
    await box().click();
    // Nothing is listed, or asked for, until something is typed, and Enter sends the form.
    await expect.element(box()).toHaveAttribute("aria-expanded", "false");
    expect(page.getByRole("listbox").query()).toBeNull();
    expect(document.querySelector("svg")).toBeNull();
    await userEvent.keyboard("{ArrowDown}{ArrowUp}");
    expect(find).not.toHaveBeenCalled();
    expect(change().query()).toBeNull();
  });

  it("lists the country's cities that match what's typed, each with what tells it from another of its name", async () => {
    const find = vi.fn(findExampleCities);
    await render(<Field find={find} />);
    await box().fill(" ber ");
    await expect.element(page.getByRole("option", { name: /^Berlin/ })).toBeVisible();
    expect(find).toHaveBeenLastCalledWith("DE", "ber");
    expect(options()).toEqual([
      "BerlinState of Berlin, Germany",
      "Bergisch GladbachNorth Rhine-Westphalia, Germany",
      "Bernau bei BerlinBrandenburg, Germany",
    ]);
    // A city whose region is its own name says its country alone, and one with a name in English says it.
    await box().fill("h");
    await expect.element(page.getByRole("option", { name: /^Hamburg/ })).toHaveTextContent("HamburgGermany");
    await box().fill("köln");
    await expect
      .element(page.getByRole("option", { name: /^Köln/ }))
      .toHaveTextContent("KölnCologne, North Rhine-Westphalia, Germany");
    // Emptied again, it lists nothing.
    await box().fill("");
    expect(page.getByRole("listbox").query()).toBeNull();
  });

  it("picks a city by a click, shows its name in the box, and says which it is under it", async () => {
    const onPick = vi.fn();
    await render(<Field onPick={onPick} />);
    await box().fill("köl");
    await page.getByRole("option", { name: /^Köln/ }).click();
    expect(onPick).toHaveBeenLastCalledWith(cologne);
    await expect.element(box()).toHaveValue("Köln");
    expect(page.getByRole("listbox").query()).toBeNull();
    await expect.element(page.getByText("Köln, Cologne, North Rhine-Westphalia, Germany")).toBeVisible();
    await expect.element(change()).toBeVisible();
    // Clicked again, it lists nothing until something else is typed, and then marks the one picked.
    await box().click();
    expect(page.getByRole("listbox").query()).toBeNull();
  });

  it("picks the city whose whole name is typed when the box is left, in its own letters or in English, and no other", async () => {
    const onPick = vi.fn();
    await render(<Field onPick={onPick} />);
    await box().fill("BERLIN");
    await expect.element(page.getByRole("option", { name: /^Berlin/ })).toBeVisible();
    await userEvent.keyboard("{Tab}");
    expect(onPick).toHaveBeenLastCalledWith(berlin);
    await expect.element(box()).toHaveValue("Berlin");
    await expect.element(page.getByText("Berlin, State of Berlin, Germany")).toBeVisible();
    await box().fill("cologne");
    await expect.element(page.getByRole("option", { name: /^Köln/ })).toBeVisible();
    await userEvent.keyboard("{Escape}");
    expect(onPick).toHaveBeenLastCalledWith(cologne);
    await expect.element(box()).toHaveValue("Köln");
    // Part of a name is no city, however few it could be.
    await box().fill("hamb");
    await expect.element(page.getByRole("option", { name: /^Hamburg/ })).toBeVisible();
    await userEvent.keyboard("{Tab}");
    expect(onPick).toHaveBeenLastCalledWith(null);
    await expect.element(box()).toHaveValue("hamb");
  });

  it("says what's wrong with it under it", async () => {
    await render(<Field problem="Please pick your city from the list." />);
    await expect.element(page.getByRole("alert")).toHaveTextContent("Please pick your city from the list.");
  });

  it("moves the arrow keys to the city under the pointer, which Enter then picks", async () => {
    const onPick = vi.fn();
    await render(<Field onPick={onPick} />);
    await box().fill("ber");
    await page.getByRole("option", { name: /^Bergisch/ }).hover();
    await expect
      .poll(() => document.getElementById(box().element().getAttribute("aria-activedescendant")!)?.textContent)
      .toMatch(/^Bergisch/);
    await userEvent.keyboard("{Enter}");
    expect(onPick).toHaveBeenLastCalledWith(exampleCities[3]);
  });

  it("picks with the arrow keys and Enter, which doesn't send the form", async () => {
    const onPick = vi.fn();
    const onSubmit = vi.fn();
    await render(<Field onPick={onPick} onSubmit={onSubmit} />);
    await box().fill("ber");
    await expect.element(page.getByRole("option", { name: /^Berlin/ })).toBeVisible();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}");
    expect(onPick).toHaveBeenLastCalledWith(exampleCities[4]);
    await expect.element(box()).toHaveValue("Bernau bei Berlin");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("unpicks the city when something else is typed, as what's typed is no city until it's picked", async () => {
    const onPick = vi.fn();
    await render(<Field start={berlin} onPick={onPick} />);
    // It starts with the city it was given picked.
    await expect.element(box()).toHaveValue("Berlin");
    await expect.element(page.getByText("Berlin, State of Berlin, Germany")).toBeVisible();
    await box().fill("Hamb");
    expect(onPick).toHaveBeenLastCalledWith(null);
    await expect.element(page.getByRole("option", { name: /^Hamburg/ })).toHaveAttribute("aria-selected", "false");
    expect(change().query()).toBeNull();
  });

  it("empties the box to pick another, with the keys back in it", async () => {
    const onPick = vi.fn();
    await render(<Field start={hamburg} onPick={onPick} />);
    await change().click();
    expect(onPick).toHaveBeenLastCalledWith(null);
    await expect.element(box()).toHaveValue("");
    await expect.element(box()).toHaveFocus();
    expect(change().query()).toBeNull();
    expect(page.getByRole("listbox").query()).toBeNull();
  });

  it("says when the country has no city that matches, and when the cities couldn't be asked for", async () => {
    let fail = false;
    await render(
      <Field
        find={async (country, typed) => {
          if (fail) throw new Error("offline");
          return findExampleCities(country, typed);
        }}
      />,
    );
    await box().fill("zz");
    await expect.element(page.getByText(copy.none("Germany"))).toBeVisible();
    expect(options()).toEqual([]);
    fail = true;
    await box().fill("zzz");
    await expect.element(page.getByText(copy.failed)).toBeVisible();
    expect(page.getByText(copy.none("Germany")).query()).toBeNull();
  });

  it("lists the answer to what was typed last, whichever answer comes back last", async () => {
    const answers = new Map<string, (cities: OfferedCity[]) => void>();
    await render(<Field find={(_country, typed) => new Promise((answer) => answers.set(typed, answer))} />);
    await box().fill("b");
    await box().fill("h");
    answers.get("h")!([hamburg]);
    await expect.element(page.getByRole("option", { name: /^Hamburg/ })).toBeVisible();
    answers.get("b")!([berlin]);
    await expect.element(page.getByRole("option", { name: /^Hamburg/ })).toBeVisible();
    expect(options()).toEqual(["HamburgGermany"]);
  });

  it("keeps the arrow keys on the list when a shorter answer comes, after they moved down the last", async () => {
    const answers = new Map<string, (cities: OfferedCity[]) => void>();
    const onPick = vi.fn();
    await render(
      <Field onPick={onPick} find={(_country, typed) => new Promise((answer) => answers.set(typed, answer))} />,
    );
    await box().fill("b");
    answers.get("b")!(exampleCities);
    await expect.element(page.getByRole("option", { name: /^Bernau/ })).toBeVisible();
    await box().fill("be");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
    answers.get("be")!([berlin]);
    await expect.poll(() => options()).toEqual(["BerlinState of Berlin, Germany"]);
    await expect
      .poll(() => document.getElementById(box().element().getAttribute("aria-activedescendant")!)?.textContent)
      .toMatch(/^Berlin/);
    await userEvent.keyboard("{Enter}");
    expect(onPick).toHaveBeenLastCalledWith(berlin);
  });

  it("picks nothing with Enter while what's typed is still being asked for, and doesn't send the form", async () => {
    const answers = new Map<string, (cities: OfferedCity[]) => void>();
    const onPick = vi.fn();
    const onSubmit = vi.fn();
    await render(
      <Field
        onPick={onPick}
        onSubmit={onSubmit}
        find={(_country, typed) => new Promise((answer) => answers.set(typed, answer))}
      />,
    );
    await box().fill("b");
    answers.get("b")!(exampleCities);
    await expect.element(page.getByRole("option", { name: /^Berlin/ })).toBeVisible();
    await box().fill("bern");
    // Berlin, first of the list for "b", is still shown, but isn't what's typed.
    await userEvent.keyboard("{Enter}");
    expect(onPick).not.toHaveBeenCalledWith(berlin);
    expect(onSubmit).not.toHaveBeenCalled();
    answers.get("bern")!([exampleCities[4]]);
    await expect.poll(() => options()).toEqual(["Bernau bei BerlinBrandenburg, Germany"]);
    await userEvent.keyboard("{Enter}");
    expect(onPick).toHaveBeenLastCalledWith(exampleCities[4]);
  });
});

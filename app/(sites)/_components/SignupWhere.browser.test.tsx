import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { freezeChoiceCopy, freezeMarchesWritten } from "@/lib/content/freeze-signups";
import { marchPlaceNames, marchPlacesCopy } from "@/lib/content/march-places";
import type { PageCity } from "@/lib/events/march-places";
import { m } from "./classes";
import FreezeChoice from "./FreezeChoice";
import { exampleCountries, findExampleCities } from "./FreezeCityField.examples";
import FreezeSignupForm from "./FreezeSignupForm";
import { noCounts } from "./FreezeSignupForm.examples";
import SignupWhere from "./SignupWhere";

/** The hero's choice over the form it leads to, sharing the choice of the page of the march in `own`. */
const both = (own: PageCity) => (
  <div className={m("frame")}>
    <FreezeChoice own={own}>
      <SignupWhere />
      <div id="register">
        <FreezeSignupForm
          marches={freezeMarchesWritten}
          counts={noCounts}
          countries={exampleCountries}
          findCities={findExampleCities}
          register={async () => ({ ok: true })}
          onRegistered={() => {}}
          motion="still"
          onLeft={() => {}}
        />
      </div>
    </FreezeChoice>
  </div>
);

const button = (name: string) => page.getByRole("link", { name: new RegExp(`^${name}`) });
const radio = (name: string) => page.getByRole("radio", { name });

afterEach(() => window.history.replaceState(null, "", window.location.pathname));

describe("SignupWhere", () => {
  it.each([
    [
      "london",
      [
        "London Register",
        "San Francisco Register",
        "New York Register",
        "Oslo Register",
        "Berlin Register",
        "Munich Register",
        "Canberra Register",
        "My city Tell me when",
      ],
    ],
    [
      "san-francisco",
      [
        "San Francisco Register",
        "New York Register",
        "London Register",
        "Oslo Register",
        "Berlin Register",
        "Munich Register",
        "Canberra Register",
        "My city Tell me when",
      ],
    ],
  ] as const)(
    "asks where they'll march on the page of %s's, its own first, each button saying what it does",
    async (own, names) => {
      await render(both(own));
      const where = page.getByRole("group", { name: marchPlacesCopy.where }).first();
      expect(
        where
          .getByRole("link")
          .elements()
          .map((link) => link.textContent),
      ).toEqual(names);
      for (const link of where.getByRole("link").elements()) {
        expect(link.getAttribute("href")).toBe("#register");
        expect(link.getAttribute("target")).toBeNull();
      }
      await expect.element(radio(marchPlaceNames[own])).toBeChecked();
    },
  );

  it("makes its choice on the form, keeping what's typed there, and goes down to it", async () => {
    await render(both("london"));
    await page.getByLabelText("Full name").fill("Jane Smith");
    await button(marchPlaceNames.elsewhere).click();
    await expect.element(radio(marchPlaceNames.elsewhere)).toBeChecked();
    expect(window.location.hash).toBe("#register");
    await expect.element(page.getByRole("combobox", { name: freezeChoiceCopy.country })).toHaveValue("United Kingdom");
    await expect.element(page.getByLabelText("Your name")).toHaveValue("Jane Smith");
    await button(marchPlaceNames["san-francisco"]).click();
    await expect.element(radio(marchPlaceNames["san-francisco"])).toBeChecked();
  });

  it("fills the site's own march alone, all one size, and each keeps its words' colour under the pointer", async () => {
    await render(both("london"));
    const places = ["london", "san-francisco", "elsewhere"] as const;
    const look = (id: (typeof places)[number]) => getComputedStyle(button(marchPlaceNames[id]).element());
    expect(look("london").backgroundColor).toBe("rgb(255, 148, 22)");
    for (const id of ["san-francisco", "elsewhere"] as const) {
      expect(look(id).borderTopColor).toBe("rgb(255, 255, 255)");
      await button(marchPlaceNames[id]).hover();
      expect(look(id).color).toBe("rgb(255, 255, 255)");
    }
    const sizes = places.map((id) => button(marchPlaceNames[id]).element().getBoundingClientRect());
    expect(new Set(sizes.map(({ width, height }) => `${Math.round(width)} ${Math.round(height)}`)).size).toBe(1);
    expect(sizes[0].height).toBeGreaterThanOrEqual(44);
  });
});

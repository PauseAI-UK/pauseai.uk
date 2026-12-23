import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { marchPlaceNames, marchPlacesCopy } from "@/lib/content/march-places";
import { freezeChoiceCopy, freezeMarchWritten } from "@/lib/content/safeai-us/march";
import styles from "../freeze.module.css";
import FreezeChoice from "./FreezeChoice";
import { exampleCountries, findExampleCities } from "./FreezeCityField.examples";
import FreezeSignupForm from "./FreezeSignupForm";
import { noCounts } from "./FreezeSignupForm.examples";
import FreezeWhere from "./FreezeWhere";

/** The hero's choice over the form it leads to, in the site's colours, sharing the page's choice. */
const both = (
  <div className={styles.colours}>
    <FreezeChoice>
      <FreezeWhere />
      <div id="register">
        <FreezeSignupForm
          march={freezeMarchWritten}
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

const button = (name: string) =>
  page
    .getByRole("group", { name: marchPlacesCopy.where })
    .first()
    .getByRole("link", { name: new RegExp(`^${name}`) });
const radio = (name: string) => page.getByRole("radio", { name });

afterEach(() => window.history.replaceState(null, "", window.location.pathname));

describe("FreezeWhere", () => {
  it("makes its choice on the form, keeping what's typed there, and goes down to it", async () => {
    await render(both);
    await page.getByLabelText("Full name").fill("Jane Smith");
    await expect.element(radio(marchPlaceNames["san-francisco"])).toBeChecked();
    await button(marchPlaceNames.elsewhere).click();
    await expect.element(radio(marchPlaceNames.elsewhere)).toBeChecked();
    expect(window.location.hash).toBe("#register");
    await expect.element(page.getByRole("combobox", { name: freezeChoiceCopy.country })).toHaveValue("United States");
    await expect.element(page.getByLabelText("Your name")).toHaveValue("Jane Smith");
    await button(marchPlaceNames["san-francisco"]).click();
    await expect.element(radio(marchPlaceNames["san-francisco"])).toBeChecked();
  });

  it("is drawn by the server on San Francisco, whatever the address says, as the page is built ahead of time", () => {
    window.history.replaceState(null, "", "?where=elsewhere");
    const drawn = document.createElement("div");
    drawn.innerHTML = renderToString(both);
    const ticked = drawn.querySelector("input[type=radio][checked]");
    expect(ticked?.closest("label")?.textContent).toBe(marchPlaceNames["san-francisco"]);
  });

  it("starts the form on the place the page's address says, until another is chosen, and on San Francisco for one it doesn't know", async () => {
    window.history.replaceState(null, "", "?where=elsewhere");
    const shown = await render(both);
    await expect.element(radio(marchPlaceNames.elsewhere)).toBeChecked();
    await button(marchPlaceNames["san-francisco"]).click();
    await expect.element(radio(marchPlaceNames["san-francisco"])).toBeChecked();
    await shown.unmount();
    window.history.replaceState(null, "", "?where=atlantis");
    await render(both);
    await expect.element(radio(marchPlaceNames["san-francisco"])).toBeChecked();
  });
});

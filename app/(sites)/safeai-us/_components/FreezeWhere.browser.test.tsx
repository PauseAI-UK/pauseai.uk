import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import {
  freezeChoiceCopy,
  freezeLozengeNames,
  freezeSignupWords,
  freezeMarchesWritten,
} from "@/lib/content/safeai-us/march";
import { FREEZE_LOZENGES } from "@/lib/events/freeze-signups";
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

const link = (name: string) => page.getByRole("link", { name, exact: true }).first();
const radio = (name: string) => page.getByRole("radio", { name });

afterEach(() => window.history.replaceState(null, "", window.location.pathname));

describe("FreezeWhere", () => {
  it("asks the form's question over the form's lozenges, each a link down to the form", async () => {
    await render(both);
    const group = page.getByRole("group", { name: freezeChoiceCopy.where }).first();
    await expect.element(group).toBeVisible();
    // Each lozenge's own link, by its name: London's has a link to its march's own page beside it.
    const links = FREEZE_LOZENGES.map((each) =>
      group.getByRole("link", { name: freezeLozengeNames[each.id], exact: true }),
    );
    for (const each of links) await expect.element(each).toHaveAttribute("href", "#register");
  });

  it("fills a march's lozenges in the site's blue and outlines the one for anywhere else in white, each tall enough to touch", async () => {
    await render(both);
    // A lozenge's shape is the link's own, or, where it has a link to its march's own page too, around both.
    const shape = (name: string) => {
      const each = link(name).element();
      return each.classList.contains(styles["lozenge-main"]) ? each.parentElement! : each;
    };
    const look = (name: string) => getComputedStyle(shape(name));
    for (const id of ["san-francisco", "london"] as const) {
      expect(look(freezeLozengeNames[id]).backgroundColor).toBe("rgb(43, 104, 255)");
      expect(look(freezeLozengeNames[id]).color).toBe("rgb(255, 255, 255)");
    }
    const elsewhere = look(freezeLozengeNames.elsewhere);
    expect(elsewhere.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(elsewhere.borderTopColor).toBe("rgb(255, 255, 255)");
    expect(elsewhere.color).toBe("rgb(255, 255, 255)");
    for (const each of FREEZE_LOZENGES) {
      expect(shape(freezeLozengeNames[each.id]).getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
    // Under the pointer each keeps its white, where a link's words would turn the site's accent.
    for (const id of ["london", "elsewhere"] as const) {
      await link(freezeLozengeNames[id]).hover();
      expect(look(freezeLozengeNames[id]).color).toBe("rgb(255, 255, 255)");
    }
  });

  it("makes its choice on the form, keeping what's typed there, and goes down to it", async () => {
    await render(both);
    await page.getByLabelText("Full name").fill("Jane Smith");
    await expect.element(radio(freezeLozengeNames["san-francisco"])).toBeChecked();
    await link(freezeLozengeNames.london).click();
    await expect.element(radio(freezeLozengeNames.london)).toBeChecked();
    await expect.element(page.getByText(freezeSignupWords.london.about)).toBeVisible();
    await expect.element(page.getByLabelText("Full name")).toHaveValue("Jane Smith");
    expect(window.location.hash).toBe("#register");
    // Somewhere else, with its country showing.
    await link(freezeLozengeNames.elsewhere).click();
    await expect.element(radio(freezeLozengeNames.elsewhere)).toBeChecked();
    await expect.element(page.getByRole("combobox", { name: freezeChoiceCopy.country })).toHaveValue("United States");
    await expect.element(page.getByLabelText("Your name")).toHaveValue("Jane Smith");
  });
});

import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { m } from "../../_components/classes";
import styles from "../freeze.module.css";
import { marchPlacesCopy } from "@/lib/content/march-places";
import { freezeMarch } from "@/lib/content/safeai-us/march";
import FreezeChoice from "../../_components/FreezeChoice";
import FreezeHero from "./FreezeHero";

describe("FreezeHero", () => {
  it("names the march, Freeze AI in the blue, with its own lede, over its photos", async () => {
    // In the site's colours, as its layout puts it.
    const shown = await render(
      <div className={styles.colours}>
        <FreezeChoice own="san-francisco">
          <FreezeHero march={freezeMarch} />
        </FreezeChoice>
      </div>,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: "March to Freeze AI" })).toBeVisible();
    await expect.element(page.getByText("Join the biggest ever demonstration for AI safety")).toBeVisible();
    const hit = shown.container.querySelector(`.${m("hero-title-hit")}`);
    expect(hit?.textContent).toBe("Freeze AI");
    expect(getComputedStyle(hit!).color).toBe("rgb(43, 104, 255)");
    expect(shown.container.querySelector(`.${styles["hero-photos"]}`)).not.toBeNull();
  });

  it("says when it is, with no place and no time zone, as it's at those times in more than one city", async () => {
    const shown = await render(
      <FreezeChoice own="san-francisco">
        <FreezeHero march={freezeMarch} />
      </FreezeChoice>,
    );
    const facts = shown.container.querySelectorAll(`.${m("hero-fact")}`);
    expect(facts).toHaveLength(1);
    expect(facts[0].textContent).toContain(freezeMarch.dateLong);
    expect(facts[0].textContent).toContain(freezeMarch.time);
    expect(facts[0].textContent).not.toContain(freezeMarch.zone);
    expect(facts[0].textContent).not.toContain(freezeMarch.city);
  });

  it("offers the choice of where to march", async () => {
    await render(
      <FreezeChoice own="san-francisco">
        <FreezeHero march={freezeMarch} />
      </FreezeChoice>,
    );
    await expect.element(page.getByRole("group", { name: marchPlacesCopy.where })).toBeVisible();
  });
});

import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { m } from "../../_components/classes";
import styles from "../treaty.module.css";
import TreatyHero from "./TreatyHero";

describe("TreatyHero", () => {
  it("names the march and its year, AI Treaty in the red and the year in white, with its own lede, over its photos", async () => {
    // In the site's colours, as its layout puts it.
    const shown = await render(
      <div className={styles.colours}>
        <TreatyHero />
      </div>,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: "March for an AI Treaty 2027" })).toBeVisible();
    await expect.element(page.getByText("Join the biggest ever demonstration for AI safety")).toBeVisible();
    const hit = shown.container.querySelector(`.${m("hero-title-hit")}`);
    expect(hit?.textContent).toBe("AI Treaty 2027");
    expect(hit?.querySelector(`.${styles.year}`)?.textContent).toBe("2027");
    expect(getComputedStyle(hit!.querySelector(`.${styles.year}`)!).color).toBe("rgb(255, 255, 255)");
    expect(shown.container.querySelector(`.${styles["hero-photos"]}`)).not.toBeNull();
  });
});

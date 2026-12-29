import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { freezeMarch } from "@/lib/content/safeai-us/march";
import { m } from "../../_components/classes";
import styles from "../freeze.module.css";
import FreezeHeader from "./FreezeHeader";

/** The bar over a page without the hero, as the site's other pages are. */
const plainPage = (
  <>
    <FreezeHeader />
    <main />
  </>
);

/** The bar over a page with the hero's title at its top, and more page below it to scroll down to. */
const heroPage = (
  <>
    <FreezeHeader />
    <main className={styles["with-hero"]}>
      <h1 className={m("hero-title")}>March to Freeze AI</h1>
      <div style={{ height: 3000 }} />
    </main>
  </>
);

const bar = () => page.getByRole("banner", { includeHidden: true });

describe("FreezeHeader", () => {
  afterEach(async () => {
    window.scrollTo(0, 0);
    await page.viewport(1280, 900);
  });

  it("shows the march's name, a link to the top of the page, links to the page's sections, and the form's as a pill", async () => {
    await page.viewport(1280, 900);
    await render(plainPage);
    const home = page.getByRole("banner").getByRole("link", { name: freezeMarch.name });
    await expect.element(home).toHaveAttribute("href", freezeMarch.path);
    await expect.element(home).toBeVisible();
    const sections = page.getByRole("navigation", { name: "On this page" }).getByRole("link");
    expect(sections.all().map((link) => [link.element().getAttribute("href"), link.element().textContent])).toEqual([
      [`${freezeMarch.path}#case-title`, "Why we’re marching"],
      [`${freezeMarch.path}#marching`, "Who’s marching"],
      [`${freezeMarch.path}#demand-title`, "What we want"],
      [`${freezeMarch.path}#on-the-day`, "On the day"],
    ]);
    const register = page.getByRole("banner").getByRole("link", { name: "Register" });
    await expect.element(register).toHaveAttribute("href", `${freezeMarch.path}#register`);
    expect(register.element().closest("nav")).toBeNull();
  });

  it("leaves the links to the sections out on a phone, keeping the name and the pill", async () => {
    await page.viewport(390, 844);
    await render(plainPage);
    await expect.element(page.getByRole("link", { name: freezeMarch.name })).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Register" })).toBeVisible();
    expect(page.getByRole("navigation", { name: "On this page" }).query()).toBeNull();
  });

  it("is out of sight on a page with the hero until its title has gone up off the screen, and goes as it comes back", async () => {
    await render(heroPage);
    await expect.element(bar()).not.toBeVisible();
    window.scrollTo(0, 1500);
    await expect.poll(() => bar().element().classList.contains(styles["header-shown"])).toBe(true);
    await expect.element(bar()).toBeVisible();
    window.scrollTo(0, 0);
    await expect.poll(() => bar().element().classList.contains(styles["header-shown"])).toBe(false);
  });
});

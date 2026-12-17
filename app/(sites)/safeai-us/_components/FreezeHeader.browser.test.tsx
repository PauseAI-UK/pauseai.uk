import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { freezeMarch } from "@/lib/content/safeai-us/march";
import FreezeHeader from "./FreezeHeader";

describe("FreezeHeader", () => {
  afterEach(() => page.viewport(1280, 900));

  it("shows the march's name, a link to the top of the page, links to the page's sections, and the form's as a pill", async () => {
    await page.viewport(1280, 900);
    await render(<FreezeHeader />);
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
    await render(<FreezeHeader />);
    await expect.element(page.getByRole("link", { name: freezeMarch.name })).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Register" })).toBeVisible();
    expect(page.getByRole("navigation", { name: "On this page" }).query()).toBeNull();
  });
});

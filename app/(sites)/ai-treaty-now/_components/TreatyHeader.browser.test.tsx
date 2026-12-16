import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { treatyMarch } from "@/lib/content/ai-treaty-now/march";
import TreatyHeader from "./TreatyHeader";

describe("TreatyHeader", () => {
  afterEach(() => page.viewport(1280, 900));

  it("shows the wide logo, a link to the top of the page, links to the page's sections, and the form's as a pill", async () => {
    await page.viewport(1280, 900);
    await render(<TreatyHeader />);
    const home = page.getByRole("banner").getByRole("link", { name: "AI Treaty Now" });
    await expect.element(home).toHaveAttribute("href", treatyMarch.path);
    await expect.element(home.getByRole("img", { name: "AI Treaty Now" })).toBeVisible();
    const sections = page.getByRole("navigation", { name: "On this page" }).getByRole("link");
    await expect
      .element(home.getByRole("img"))
      .toHaveAttribute("src", expect.stringContaining("AI-Treaty-Now-Wide-Logo.svg"));
    expect(sections.all().map((link) => [link.element().getAttribute("href"), link.element().textContent])).toEqual([
      [`${treatyMarch.path}#case-title`, "Why we’re marching"],
      [`${treatyMarch.path}#marching`, "Who’s marching"],
      [`${treatyMarch.path}#demand-title`, "What we want"],
      [`${treatyMarch.path}#on-the-day`, "On the day"],
    ]);
    const register = page.getByRole("banner").getByRole("link", { name: "Register" });
    await expect.element(register).toHaveAttribute("href", `${treatyMarch.path}#register`);
    expect(register.element().closest("nav")).toBeNull();
  });

  it("leaves the links to the sections out on a phone, keeping the logo and the pill", async () => {
    await page.viewport(390, 844);
    await render(<TreatyHeader />);
    await expect.element(page.getByRole("img", { name: "AI Treaty Now" })).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Register" })).toBeVisible();
    expect(page.getByRole("navigation", { name: "On this page" }).query()).toBeNull();
  });
});

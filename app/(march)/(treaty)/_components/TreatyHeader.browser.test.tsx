import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { treatyMarch } from "@/lib/content/treaty-march";
import TreatyHeader from "./TreatyHeader";

describe("TreatyHeader", () => {
  it("shows the wide logo, a link to the top of the page, links to the page's sections, and the form's as a pill", async () => {
    await render(<TreatyHeader />);
    const home = page.getByRole("banner").getByRole("link", { name: "AI Treaty Now" });
    await expect.element(home).toHaveAttribute("href", treatyMarch.path);
    await expect.element(home.getByRole("img", { name: "AI Treaty Now" })).toBeVisible();
    const sections = page.getByRole("navigation", { name: "On this page" }).getByRole("link");
    await expect
      .element(home.getByRole("img"))
      .toHaveAttribute("src", expect.stringContaining("AI-Treaty-Now-Wide-Logo.svg"));
    expect(sections.all().map((link) => [link.element().getAttribute("href"), link.element().textContent])).toEqual([
      ["#case-title", "Why we’re marching"],
      ["#marching", "Who’s marching"],
      ["#demand-title", "What we want"],
      ["#on-the-day", "On the day"],
    ]);
    const register = page.getByRole("banner").getByRole("link", { name: "Register" });
    await expect.element(register).toHaveAttribute("href", "#register");
    expect(register.element().closest("nav")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { TREATY_IMAGES } from "@/lib/site-hosts";
import TreatyMarching from "./TreatyMarching";

describe("TreatyMarching", () => {
  it("shows each group marching by its logo, linked to its site, AI Treaty Now's in the middle, each a file served as it is", async () => {
    await render(<TreatyMarching />);
    const band = page.getByRole("region", { name: "Who’s marching" });
    await expect.element(band).toHaveAttribute("id", "marching");
    const links = band.getByRole("link").all();
    expect(
      links.map((link) => [link.element().querySelector("img")!.alt, link.element().getAttribute("href")]),
    ).toEqual([
      ["QuitGPT", "https://quitgpt.org"],
      ["Stop the AI Race", "https://stoptherace.ai/"],
      ["AI Treaty Now", "https://aitreaty.now"],
      ["Ban RSI", "https://banrsi.ai"],
      ["PauseAI", "https://pauseai.info"],
    ]);
    for (const link of links) {
      expect(link.element().getAttribute("target")).toBe("_blank");
      expect(link.element().querySelector("img")!.getAttribute("src")).toMatch(
        new RegExp(`^${TREATY_IMAGES}/.+\\.(svg|webp)$`),
      );
    }
  });

  it("serves a logo drawn as pixels as its copies at twice its height shown, AVIF first", async () => {
    await render(<TreatyMarching />);
    const quitGpt = page.getByRole("img", { name: "QuitGPT" }).element();
    expect(quitGpt.getAttribute("src")).toBe(`${TREATY_IMAGES}/groups/quitgpt-logo-176h.webp`);
    expect(quitGpt.closest("picture")!.querySelector("source")!.getAttribute("srcset")).toBe(
      `${TREATY_IMAGES}/groups/quitgpt-logo-176h.avif`,
    );
  });
});

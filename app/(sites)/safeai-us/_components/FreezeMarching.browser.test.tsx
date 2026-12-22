import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { ALLIANCE_IMAGES } from "@/lib/site-hosts";
import FreezeMarching from "./FreezeMarching";

describe("FreezeMarching", () => {
  it("shows each group marching by its logo, linked to its site, each a file served as it is", async () => {
    await render(<FreezeMarching />);
    const band = page.getByRole("region", { name: "Who’s marching" });
    await expect.element(band).toHaveAttribute("id", "marching");
    const links = band.getByRole("link").all();
    expect(
      links.map((link) => [link.element().querySelector("img")!.alt, link.element().getAttribute("href")]),
    ).toEqual([
      ["QuitGPT", "https://quitgpt.org"],
      ["Stop the AI Race", "https://stoptherace.ai/"],
      ["Irreplaceable", "https://irreplaceable.org"],
      ["Humans in Control", "https://humansincontrol.org"],
      ["Ban RSI", "https://banrsi.ai"],
      ["Evitable", "https://evitable.com"],
      ["PauseAI", "https://pauseai.info"],
    ]);
    for (const link of links) {
      expect(link.element().getAttribute("target")).toBe("_blank");
      expect(link.element().querySelector("img")!.getAttribute("src")).toMatch(
        new RegExp(`^${ALLIANCE_IMAGES}/.+\\.(svg|webp)$`),
      );
    }
  });

  it("serves a logo drawn as pixels as its copies at twice its height shown, AVIF first", async () => {
    await render(<FreezeMarching />);
    const quitGpt = page.getByRole("img", { name: "QuitGPT" }).element();
    expect(quitGpt.getAttribute("src")).toBe(`${ALLIANCE_IMAGES}/groups/quitgpt-logo-142h.webp`);
    expect(quitGpt.closest("picture")!.querySelector("source")!.getAttribute("srcset")).toBe(
      `${ALLIANCE_IMAGES}/groups/quitgpt-logo-142h.avif`,
    );
  });
});

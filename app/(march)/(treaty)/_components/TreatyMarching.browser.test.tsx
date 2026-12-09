import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { TREATY_IMAGES } from "@/lib/site-hosts";
import TreatyMarching from "./TreatyMarching";

describe("TreatyMarching", () => {
  it("shows each group marching by its logo, linked to its site, AI Treaty Now's in the middle", async () => {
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
      expect(decodeURIComponent(link.element().querySelector("img")!.getAttribute("src")!)).toContain(
        `${TREATY_IMAGES}/`,
      );
    }
  });
});

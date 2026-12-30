import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import FreezeFooter from "./FreezeFooter";

it("links to the march's X and Instagram accounts, and to each of its email addresses", async () => {
  await render(<FreezeFooter />);
  const links = page.getByRole("contentinfo").getByRole("link").all();
  expect(
    links.map((link) => [
      link.element().getAttribute("aria-label") ?? link.element().textContent,
      link.element().getAttribute("href"),
    ]),
  ).toEqual([
    ["X", "https://x.com/marchtofreezeai"],
    ["Instagram", "https://www.instagram.com/marchtofreezeai/"],
    [`hello@${ALLIANCE_HOST}`, `mailto:hello@${ALLIANCE_HOST}`],
    [`press@${ALLIANCE_HOST}`, `mailto:press@${ALLIANCE_HOST}`],
  ]);
});

import { expect, it } from "vitest";
import { GET } from "./route";

it("lets every page of Safe AI Alliance US's be read, and points to its own sitemap", async () => {
  const res = GET();
  expect(res.headers.get("content-type")).toBe("text/plain");
  expect(await res.text()).toBe("User-Agent: *\nAllow: /\n\nSitemap: https://marchtofreezeai.org/sitemap.xml\n");
});

import { expect, it } from "vitest";
import { GET } from "./route";

it("lets every page of AI Treaty Now's be read, and points to its own sitemap", async () => {
  const res = GET();
  expect(res.headers.get("content-type")).toBe("text/plain");
  expect(await res.text()).toBe("User-Agent: *\nAllow: /\n\nSitemap: https://aitreaty.now/sitemap.xml\n");
});

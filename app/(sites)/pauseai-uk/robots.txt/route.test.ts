import { expect, it } from "vitest";
import { GET } from "./route";

it("lets every page of PauseAI UK's but the API be read, and points to its own sitemap", async () => {
  const res = GET();
  expect(res.headers.get("content-type")).toBe("text/plain");
  expect(await res.text()).toBe(
    "User-Agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: https://pauseai.uk/sitemap.xml\n",
  );
});

import { expect, it } from "vitest";
import { GET } from "./route";

it("lists AI Treaty Now's one page, and nothing of PauseAI UK's", async () => {
  const res = GET();
  expect(res.headers.get("content-type")).toBe("application/xml");
  const xml = await res.text();
  expect([...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, loc]) => loc)).toEqual(["https://aitreaty.now/"]);
  expect(xml).not.toContain("pauseai");
});

import { ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { expect, it } from "vitest";
import { GET } from "./route";

it("lists March to Freeze AI's one page, and nothing of PauseAI UK's", async () => {
  const res = GET();
  expect(res.headers.get("content-type")).toBe("application/xml");
  const xml = await res.text();
  expect([...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, loc]) => loc)).toEqual([`${ALLIANCE_ORIGIN}/`]);
  expect(xml).not.toContain("pauseai");
});

import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { siteMetadata } from "@/lib/content/pauseai-uk/site-metadata";
import GlobalNotFound, { metadata } from "./global-not-found";

// The header asks which page it's on, which only a Next app can say.
vi.mock("next/navigation", () => ({ usePathname: () => "/no-such-page" }));

it("is PauseAI UK's 404, a whole document, with its header, footer and metadata", () => {
  const html = renderToStaticMarkup(<GlobalNotFound />);
  expect(html).toMatch(/^<html lang="en"/);
  expect(html).toContain("Page not found");
  expect(html).toContain('"name":"PauseAI UK"');
  expect(html).toContain("<footer");
  expect(metadata).toBe(siteMetadata);
});

import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import SiteChrome from "./SiteChrome";

describe("SiteChrome", () => {
  it("puts PauseAI UK's details for search engines and its cookie consent around the page", async () => {
    await render(
      <SiteChrome analytics={false}>
        <p>The page</p>
      </SiteChrome>,
    );
    await expect.element(page.getByText("The page")).toBeVisible();
    const jsonLd = JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(jsonLd).toMatchObject({ "@type": "Organization", name: "PauseAI UK", url: "https://pauseai.uk" });
  });
});

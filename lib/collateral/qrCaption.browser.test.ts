import { afterEach, describe, expect, it, vi } from "vitest";
import { CAPTION_FONT } from "./captionFonts";
import { captionFontCss } from "./qrCaption";

// The SVG download embeds the caption fonts, fetched from the site.
afterEach(() => vi.restoreAllMocks());

describe("captionFontCss", () => {
  it("inlines the caption font as a base64 @font-face rule, fetching it once", async () => {
    const fetchSpy = vi.spyOn(window, "fetch");
    const css = await captionFontCss();
    const { family, weightRange } = CAPTION_FONT;
    expect(css).toContain(`font-family:"${family}";font-weight:${weightRange};src:url(data:font/woff2;base64,`);
    expect(css.length).toBeGreaterThan(10_000);
    expect(await captionFontCss()).toBe(css);
    expect(fetchSpy.mock.calls.length).toBeLessThanOrEqual(1);
  });
});

// The fonts of the caption under a standalone QR code (qrCaption.ts), apart from its
// layout, so code that draws a QR code needn't load the caption's measuring and fonts.
export type CaptionKind = "label" | "link";

/** The fonts a caption line can be set in: like a headline, or like body text. */
export type CaptionFont = "headline" | "body";

/** The font each line of a caption is set in, which an organisation chooses (QrBrand). */
export type CaptionFonts = Record<CaptionKind, CaptionFont>;

/** Both families are canvas fonts (canvasFonts.client.ts). */
export const CAPTION_FONTS: Record<CaptionFont, { family: string; weight: number; file: string; weightRange: string }> =
  {
    headline: { family: "PAI Lato", weight: 900, file: "/fonts/lato-latin-900-normal.woff2", weightRange: "900" },
    body: { family: "PAI Inter", weight: 500, file: "/fonts/inter-latin-wght-normal.woff2", weightRange: "100 900" },
  };

/** Canvas and SVG font shorthand, with fallbacks for SVGs opened where the embedded fonts are not supported. */
export function captionFont(font: CaptionFont, fontSize: number): string {
  const { family, weight } = CAPTION_FONTS[font];
  const fallback = font === "headline" ? "Lato, Arial, sans-serif" : "Inter, Arial, sans-serif";
  return `${weight} ${fontSize}px "${family}", ${fallback}`;
}

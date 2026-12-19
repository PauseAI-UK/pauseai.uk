// The font of the caption under a standalone QR code (qrCaption.ts), apart from its
// layout, so code that draws a QR code needn't load the caption's measuring and font.
export type CaptionKind = "label" | "link";

/** The label and the link are both set like a headline. The family is a canvas font (canvasFonts.client.ts). */
export const CAPTION_FONT = {
  family: "PAI Lato",
  weight: 900,
  file: "/fonts/lato-latin-900-normal.woff2",
  weightRange: "900",
};

/** Canvas and SVG font shorthand, with fallbacks for SVGs opened where the embedded font is not supported. */
export function captionFont(fontSize: number): string {
  return `${CAPTION_FONT.weight} ${fontSize}px "${CAPTION_FONT.family}", Lato, Arial, sans-serif`;
}

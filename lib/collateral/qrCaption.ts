import { getBytes } from "@/lib/ask-server";
import { CAPTION_FONT, type CaptionKind } from "./captionFonts";
import { QR_PANEL_PAD } from "./qr";
import { fitText } from "./text";

/**
 * Text printed under a standalone QR code: an optional label, like "Join PauseAI UK", and optionally the link the
 * code opens, so people without a camera can still type it.
 */
export interface QrCaption {
  label: string;
  link: string;
}

export interface CaptionLine {
  kind: CaptionKind;
  text: string;
  fontSize: number;
  /** Alphabetic baseline, in px from the top of the whole image. Text is centred horizontally. */
  baseline: number;
}

export interface CaptionLayout {
  /** Height of the whole image: the square code panel plus the caption under it. */
  height: number;
  lines: CaptionLine[];
  /** True when some text only fits by going past the edges, even at its smallest size. */
  overflow: boolean;
}

/** Width of `text` in the caption font, in px. Injected so tests can run without a canvas. */
export type CaptionMeasure = (text: string, fontSize: number) => number;

/** Where the baseline sits inside a line box, as a share of the line height. */
const BASELINE_IN_LINE = 0.8;

/**
 * Lays the caption out under a `size` px square code panel. Everything scales with `size`, so the preview, the SVG and
 * the PNG all wrap the same way. The label and the link start at the same size, and each shrinks to fit if it must.
 */
export function captionLayout(size: number, caption: QrCaption, measure: CaptionMeasure): CaptionLayout {
  const label = caption.label.trim();
  const link = caption.link.trim();
  if (!label && !link) return { height: size, lines: [], overflow: false };

  // The code panel's own padding already leaves a gap under the code, so the caption starts right below the panel.
  const pad = size * QR_PANEL_PAD;
  const maxWidth = size - pad * 2;
  const lines: CaptionLine[] = [];
  let overflow = false;
  let y = size;

  const maxFont = size * 0.085;
  const block = (kind: CaptionKind, text: string, minFont: number, maxLines: number) => {
    const lineHeight = 1.2;
    const fit = fitText(measure, text, {
      maxWidth,
      maxHeight: maxFont * lineHeight * maxLines,
      maxFont,
      minFont,
      lineHeight,
    });
    overflow ||= fit.overflow;
    fit.lines.forEach((line, i) => {
      lines.push({
        kind,
        text: line,
        fontSize: fit.fontSize,
        baseline: y + (i + BASELINE_IN_LINE) * fit.lineHeightPx,
      });
    });
    y += fit.height;
  };

  if (label) block("label", label, size * 0.05, 2);
  if (label && link) y += size * 0.01;
  // Links have no spaces to wrap at, so they stay on one line and shrink instead.
  if (link) block("link", link, size * 0.03, 1);

  return { height: Math.ceil(y + pad), lines, overflow };
}

let fontCssPromise: Promise<string> | null = null;

/**
 * An @font-face rule with the caption font inlined, for SVG downloads, so the text looks the same wherever the file
 * is opened. It is only fetched once a caption is used.
 */
export function captionFontCss(): Promise<string> {
  const { family, file, weightRange } = CAPTION_FONT;
  fontCssPromise ??= getBytes(file)
    .then((bytes) => {
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return `@font-face{font-family:"${family}";font-weight:${weightRange};src:url(data:font/woff2;base64,${btoa(binary)}) format("woff2");}`;
    })
    .catch((e: unknown) => {
      // Let a later call try again.
      fontCssPromise = null;
      throw e;
    });
  return fontCssPromise;
}

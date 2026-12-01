// How many of a design's QR codes fit, and how big: its own file, as it reads
// the formats' layouts (./formats.ts), which the site's footer, drawing its
// own code with ./qr.ts, has no use for.
import type { QrSize } from "./design";
import { aspectClass, layoutMarginUnits } from "./formats";
import { MAX_QR_CODES, QR_MIN_MODULE_PX, QR_MIN_PRINT_MM, QR_PANEL_PAD, qrMatrix, qrTarget } from "./qr";

/** One QR may take this share of the shorter side of the design, several share a smaller cap. */
export const QR_MAX_SHARE_SINGLE = 0.32;
export const QR_MAX_SHARE_MULTI = 0.26;
/** Gap between side-by-side codes, in design units. */
export const QR_GAP_UNITS = 24;

export interface QrPlan {
  ok: boolean;
  /** Panel size in export pixels when `ok`. All codes share it. */
  size: number;
  /** How many of the codes fit. Always the first `shown` in the list. */
  shown: number;
  /** Why nothing is drawn, or a warning when only some are. */
  reason?: string;
}

/**
 * Decides how many QR codes fit and how big they are. It aims for a comfortable
 * default size per layout, grows it to the minimum scannable size, and drops
 * codes from the end (or all of them, on e.g. an X header) when the minimum
 * would crowd the design.
 */
export function qrPlan(opts: {
  /** Export pixel size of the trimmed design. */
  width: number;
  height: number;
  /** Set for print formats. */
  dpi?: number;
  urls: string[];
  track: boolean;
  /** The volunteer's preferred size. Medium when left out. */
  sizePref?: QrSize;
}): QrPlan {
  const targets = opts.urls
    .map((u) => qrTarget(u, opts.track))
    .filter(Boolean)
    .slice(0, MAX_QR_CODES);
  if (targets.length === 0) return { ok: false, size: 0, shown: 0, reason: "Add a web address to make a QR code." };

  const modules = targets.map((t) => qrMatrix(t).length);
  const u = Math.sqrt(opts.width * opts.height) / 1000;
  const cls = aspectClass(opts.width, opts.height);
  const sizeScale = opts.sizePref === "l" ? 1.3 : 1;
  const preferred = (cls === "banner" ? 150 : cls === "story" ? 250 : 210) * u * sizeScale;
  // Large may also take a bigger share of the design than the usual cap.
  const shareScale = opts.sizePref === "l" ? 1.25 : 1;
  const contentWidth = opts.width - 2 * layoutMarginUnits(cls) * u;
  const gap = QR_GAP_UNITS * u;
  const short = Math.min(opts.width, opts.height);
  const byPhysical = opts.dpi ? (QR_MIN_PRINT_MM / 25.4) * opts.dpi : 0;

  for (let k = targets.length; k >= 1; k--) {
    const widest = Math.max(...modules.slice(0, k));
    const min = Math.ceil(Math.max((QR_MIN_MODULE_PX * widest) / (1 - 2 * QR_PANEL_PAD), byPhysical));
    const cap = Math.min(
      short * (k === 1 ? QR_MAX_SHARE_SINGLE : QR_MAX_SHARE_MULTI) * shareScale,
      (contentWidth - (k - 1) * gap) / k,
    );
    // Only the scannable minimum can rule a QR out. The preferred size is just clamped to the cap.
    if (min <= cap) {
      return {
        ok: true,
        size: Math.round(Math.min(Math.max(preferred, min), cap)),
        shown: k,
        reason:
          k < targets.length
            ? `Only ${k} of ${targets.length} QR codes fit at a scannable size on this format.`
            : undefined,
      };
    }
  }
  return {
    ok: false,
    size: 0,
    shown: 0,
    reason: "Too small to scan at this size, so it is hidden. Try a bigger format.",
  };
}

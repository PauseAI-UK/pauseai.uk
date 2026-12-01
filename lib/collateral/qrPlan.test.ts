import { describe, expect, it } from "vitest";
import { QR_MIN_MODULE_PX, QR_MIN_PRINT_MM, QR_PANEL_PAD, qrMatrix, qrMinScreenPx, qrTarget } from "./qr";
import { QR_MAX_SHARE_MULTI, QR_MAX_SHARE_SINGLE, qrPlan } from "./qrPlan";

describe("qrPlan", () => {
  const base = { urls: ["pauseai.uk"], track: true };
  const px = (plan: { size: number }, width: number, urls = base.urls) => {
    const modules = qrMatrix(qrTarget(urls[0], true)).length;
    return (plan.size * (1 - 2 * QR_PANEL_PAD)) / modules;
  };

  it("needs a web address", () => {
    expect(qrPlan({ ...base, urls: [], width: 1080, height: 1080 }).ok).toBe(false);
  });

  it("fits comfortably on a square post at or above the pixel minimum", () => {
    const plan = qrPlan({ ...base, width: 1080, height: 1080 });
    expect(plan.ok).toBe(true);
    expect(plan.shown).toBe(1);
    expect(px(plan, 1080)).toBeGreaterThanOrEqual(QR_MIN_MODULE_PX - 0.1);
  });

  it("is hidden on an X header, where it would be too small or crowd the design", () => {
    const plan = qrPlan({ ...base, width: 1500, height: 500 });
    expect(plan.ok).toBe(false);
    expect(plan.reason).toMatch(/too small/i);
  });

  it("still fits on a tall story even though the preferred size is above the cap", () => {
    const plan = qrPlan({ ...base, width: 1080, height: 1920 });
    expect(plan.ok).toBe(true);
    expect(plan.size).toBeLessThanOrEqual(1080 * QR_MAX_SHARE_SINGLE + 1);
  });

  it("is at least 25mm wide on print", () => {
    const plan = qrPlan({ ...base, width: 1748, height: 2480, dpi: 300 });
    expect(plan.ok).toBe(true);
    expect(plan.size).toBeGreaterThanOrEqual((QR_MIN_PRINT_MM / 25.4) * 300);
  });

  it("fits several codes on a flyer at one shared size", () => {
    const plan = qrPlan({
      ...base,
      urls: ["pauseai.uk", "luma.com/pauseai.uk", "pauseai.uk/donate"],
      width: 1748,
      height: 2480,
      dpi: 300,
    });
    expect(plan.ok).toBe(true);
    expect(plan.shown).toBe(3);
    expect(plan.reason).toBeUndefined();
    expect(plan.size).toBeGreaterThanOrEqual((QR_MIN_PRINT_MM / 25.4) * 300);
    expect(plan.size).toBeLessThanOrEqual(2480 * QR_MAX_SHARE_MULTI + 1);
  });

  it("drops codes from the end, with a warning, when they cannot all fit", () => {
    const urls = ["pauseai.uk", "luma.com/pauseai.uk", "pauseai.uk/donate", "pauseai.uk/join"];
    const plan = qrPlan({ ...base, urls, width: 720, height: 720 });
    expect(plan.ok).toBe(true);
    expect(plan.shown).toBeLessThan(urls.length);
    expect(plan.reason).toMatch(/only \d of 4/i);
  });

  it("never lets the codes overflow the content width or take too much height", () => {
    const urls = ["pauseai.uk", "luma.com/pauseai.uk", "pauseai.uk/donate", "pauseai.uk/join"];
    for (const [w, h, dpi] of [
      [1080, 1080],
      [1080, 1920],
      [1600, 900],
      [1748, 2480, 300],
      [1240, 1748, 300],
    ] as const) {
      const plan = qrPlan({ ...base, urls, width: w, height: h, dpi });
      if (!plan.ok) continue;
      expect(plan.size).toBeLessThanOrEqual(
        Math.min(w, h) * (plan.shown === 1 ? QR_MAX_SHARE_SINGLE : QR_MAX_SHARE_MULTI) + 1,
      );
      expect(plan.size * plan.shown).toBeLessThan(w);
    }
  });
});

describe("qrPlan size preference", () => {
  const plan = (sizePref?: "m" | "l") =>
    qrPlan({ urls: ["pauseai.uk"], track: false, width: 1080, height: 1350, sizePref });

  it("makes Large larger than the default Medium", () => {
    expect(plan("m").size).toBe(plan().size);
    expect(plan("l").size).toBeGreaterThan(plan().size);
  });

  it("never goes below the scannable minimum", () => {
    expect(plan("m").size).toBeGreaterThanOrEqual(qrMinScreenPx(qrMatrix("https://pauseai.uk").length));
  });
});

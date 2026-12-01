import { describe, expect, it } from "vitest";
import {
  displayLink,
  isEmailLink,
  isQrLink,
  isWebAddress,
  MAX_QR_CODES,
  normaliseUrl,
  QR_MIN_MODULE_PX,
  QR_MIN_PRINT_MM,
  qrFilenameStem,
  qrMatrix,
  qrMinPrintMm,
  qrMinScreenPx,
  qrTarget,
  usableQrCodes,
} from "./qr";

describe("normaliseUrl", () => {
  it("adds https to bare addresses", () => {
    expect(normaliseUrl("pauseai.uk/london")).toBe("https://pauseai.uk/london");
  });

  it("keeps existing schemes and trims", () => {
    expect(normaliseUrl("  http://example.com ")).toBe("http://example.com");
  });

  it("returns empty for empty input", () => {
    expect(normaliseUrl("   ")).toBe("");
  });

  it("adds mailto to a bare email address, and keeps one already there", () => {
    expect(normaliseUrl(" hello@pauseai.uk ")).toBe("mailto:hello@pauseai.uk");
    expect(normaliseUrl("MAILTO:hello@pauseai.uk?subject=Hi")).toBe("mailto:hello@pauseai.uk?subject=Hi");
  });

  it("encodes an email's subject and body, and tidies its copies", () => {
    expect(
      normaliseUrl("hello@pauseai.uk?Subject=Flyer request&cc=jane.smith@example.com, john@example.com&bcc=a@b.co"),
    ).toBe("mailto:hello@pauseai.uk?subject=Flyer%20request&cc=jane.smith@example.com,john@example.com&bcc=a@b.co");
    expect(normaliseUrl("mailto:hello@pauseai.uk?body=50% off&subject=Hi%20there&")).toBe(
      "mailto:hello@pauseai.uk?body=50%25%20off&subject=Hi%20there",
    );
    expect(normaliseUrl("mailto:hello@pauseai.uk?body=a=b?")).toBe("mailto:hello@pauseai.uk?body=a%3Db%3F");
  });

  it("leaves an email link it can't read as typed", () => {
    expect(normaliseUrl("mailto:hello")).toBe("mailto:hello");
  });
});

describe("isEmailLink", () => {
  it.each([
    "hello@pauseai.uk",
    "mailto:jane.smith@example.co.uk",
    "mailto:hello@pauseai.uk?subject=Flyers&body=Hi",
    "hello@pauseai.uk?subject=Flyer request&cc=jane.smith@example.com",
    "mailto:hello@pauseai.uk?",
  ])("accepts %j", (input) => {
    expect(isEmailLink(input)).toBe(true);
  });

  it.each([
    "",
    "mailto:",
    "mailto:hello",
    "mailto:hello@pauseai",
    "hello@pauseai.uk please",
    "pauseai.uk",
    "hello@pauseai.uk?subjct=Hi",
    "hello@pauseai.uk?cc=jane",
    "hello@pauseai.uk?cc=jane.smith@example.com,",
  ])("rejects %j", (input) => {
    expect(isEmailLink(input)).toBe(false);
  });
});

describe("isQrLink", () => {
  it("takes a web address or an email link, and nothing else", () => {
    expect(isQrLink("pauseai.uk/join")).toBe(true);
    expect(isQrLink("mailto:hello@pauseai.uk")).toBe(true);
    expect(isQrLink("not a link")).toBe(false);
  });
});

describe("isWebAddress", () => {
  it.each(["pauseai.uk", "pauseai.uk/join?x=1", "https://lu.ma/abc123", " www.example.co.uk "])(
    "accepts %j",
    (input) => {
      expect(isWebAddress(input)).toBe(true);
    },
  );

  it.each([
    "",
    "not a url",
    "pauseai",
    "https://",
    "mailto:hello@pauseai.uk",
    "hello@pauseai.uk",
    "pauseai.uk/some page",
  ])("rejects %j", (input) => {
    expect(isWebAddress(input)).toBe(false);
  });
});

describe("qrTarget", () => {
  it("opens the address as typed, with https added", () => {
    expect(qrTarget("pauseai.uk", false)).toBe("https://pauseai.uk");
    expect(qrTarget("pauseai.uk/a?x=1#b", false)).toBe("https://pauseai.uk/a?x=1#b");
  });

  // UTM tagging is switched off for now, so even `track: true` leaves the address alone.
  it("does not add utm params, even when asked", () => {
    expect(qrTarget("pauseai.uk", true)).toBe("https://pauseai.uk");
  });

  // Restore this test together with the UTM block in qrTarget.
  // it("appends utm params, respecting existing queries and hashes", () => {
  //   expect(qrTarget("pauseai.uk", true)).toBe("https://pauseai.uk?utm_source=collateral&utm_medium=qr");
  //   expect(qrTarget("pauseai.uk/a?x=1", true)).toBe("https://pauseai.uk/a?x=1&utm_source=collateral&utm_medium=qr");
  //   expect(qrTarget("pauseai.uk/a#b", true)).toBe("https://pauseai.uk/a?utm_source=collateral&utm_medium=qr#b");
  // });
});

describe("qrMatrix", () => {
  it("returns a square matrix with finder patterns in the corners", () => {
    const m = qrMatrix("https://pauseai.uk");
    expect(m.length).toBeGreaterThanOrEqual(21);
    for (const row of m) expect(row.length).toBe(m.length);
    expect(m[0][0]).toBe(true);
    expect(m[0][m.length - 1]).toBe(true);
    expect(m[m.length - 1][0]).toBe(true);
  });
});

describe("usableQrCodes", () => {
  it("skips rows with no address and caps the count", () => {
    const rows = [
      { label: "a", url: "" },
      { label: "b", url: " " },
      ...Array.from({ length: 6 }, (_, n) => ({ label: `c${n}`, url: `x.com/${n}` })),
    ];
    const usable = usableQrCodes(rows);
    expect(usable).toHaveLength(MAX_QR_CODES);
    expect(usable[0].label).toBe("c0");
  });
});

describe("qrFilenameStem", () => {
  it("builds a readable, safe name from the address", () => {
    expect(qrFilenameStem("https://www.pauseai.uk/join?x=1")).toBe("pauseai-uk-join");
    expect(qrFilenameStem("luma.com/pauseai.uk")).toBe("luma-com-pauseai-uk");
    expect(qrFilenameStem("mailto:hello@pauseai.uk?subject=Hi")).toBe("hello-pauseai-uk");
  });

  it("never returns an empty or unsafe name", () => {
    expect(qrFilenameStem("")).toBe("code");
    expect(qrFilenameStem("../../etc/passwd")).not.toMatch(/[./\\]/);
    expect(qrFilenameStem("a".repeat(200)).length).toBeLessThanOrEqual(40);
  });
});

describe("print and screen size guidance", () => {
  it("never goes below 25mm and grows with density", () => {
    expect(qrMinPrintMm(29)).toBe(QR_MIN_PRINT_MM);
    expect(qrMinPrintMm(77)).toBeGreaterThan(QR_MIN_PRINT_MM);
  });

  it("matches the pixel-per-module rule", () => {
    expect(qrMinScreenPx(45)).toBeGreaterThanOrEqual(45 * QR_MIN_MODULE_PX);
  });
});

describe("displayLink", () => {
  it.each([
    ["https://pauseai.uk/join", "pauseai.uk/join"],
    ["pauseai.uk/", "pauseai.uk"],
    ["https://www.example.com/a?b=1", "example.com/a?b=1"],
    ["mailto:hello@pauseai.uk?subject=Hi", "hello@pauseai.uk"],
    ["", ""],
  ])("shows %s as %s", (input, expected) => {
    expect(displayLink(input)).toBe(expected);
  });
});

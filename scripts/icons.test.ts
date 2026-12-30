import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { iconsFrom, squared } from "./icons.mjs";

/** A logo twice as wide as it's high, all red. */
const WIDE = `<?xml version="1.0"?>
<svg width="200" height="100" viewBox="10 20 40 20" xmlns="http://www.w3.org/2000/svg" fill="none"><rect x="10" y="20" width="40" height="20" fill="#f00"/></svg>`;

/** The colour of a picture's pixel, as red, green, blue and how solid it is. */
async function pixel(file: Buffer, x: number, y: number) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
}

describe("squared", () => {
  it("puts a logo in the middle of a square, by its viewBox, keeping the rest of what its <svg> says", () => {
    expect(squared(WIDE)).toEqual({
      side: 40,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><svg x="0" y="10" width="40" height="20" viewBox="10 20 40 20" xmlns="http://www.w3.org/2000/svg" fill="none"><rect x="10" y="20" width="40" height="20" fill="#f00"/></svg></svg>\n`,
    });
  });

  it("goes by its width and height with no viewBox, and refuses a file with neither, or that's no SVG", () => {
    expect(squared(`<svg width="30px" height="60px"></svg>`).svg).toContain(`x="15" y="0" width="30" height="60"`);
    expect(() => squared(`<svg xmlns="x"></svg>`)).toThrow("says no size");
    expect(() => squared("a PNG")).toThrow("isn't an SVG");
  });
});

describe("iconsFrom", () => {
  it("makes the four files: the PNG see-through round the logo, the phone's icon white there", async () => {
    const icons = await iconsFrom(WIDE);
    expect(Object.keys(icons)).toEqual(["favicon.svg", "favicon-96x96.png", "favicon.ico", "apple-touch-icon.png"]);
    expect(await sharp(icons["favicon-96x96.png"]).metadata()).toMatchObject({ width: 96, height: 96 });
    expect(await pixel(icons["favicon-96x96.png"], 48, 48)).toEqual([255, 0, 0, 255]);
    expect((await pixel(icons["favicon-96x96.png"], 48, 5))[3]).toBe(0);
    expect(await sharp(icons["apple-touch-icon.png"]).metadata()).toMatchObject({ width: 180, height: 180 });
    expect(await pixel(icons["apple-touch-icon.png"], 90, 90)).toEqual([255, 0, 0, 255]);
    expect(await pixel(icons["apple-touch-icon.png"], 90, 5)).toEqual([255, 255, 255, 255]);
  });

  it("packs three sizes into the .ico, each a picture of the size its entry says", async () => {
    const { "favicon.ico": file } = await iconsFrom(WIDE);
    expect([file.readUInt16LE(0), file.readUInt16LE(2), file.readUInt16LE(4)]).toEqual([0, 1, 3]);
    for (const [i, size] of [16, 32, 48].entries()) {
      const at = 6 + 16 * i;
      expect(file.readUInt8(at)).toBe(size);
      const from = file.readUInt32LE(at + 12);
      const png = file.subarray(from, from + file.readUInt32LE(at + 8));
      expect(await sharp(png).metadata()).toMatchObject({ format: "png", width: size, height: size });
    }
  });
});

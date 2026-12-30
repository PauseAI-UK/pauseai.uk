#!/usr/bin/env node
// An organisation's four icons, from its logo (lib/organisation-icons.ts says
// where each is used):
//
//   npm run icons -- <logo.svg> <organisation's folder in public/>
//   npm run icons -- tmp/logo.svg safeai-us
//
// It writes, over any there, public/<folder>/images/favicon/'s favicon.svg,
// the logo in a square box; favicon-96x96.png; favicon.ico, with three sizes
// in it; and apple-touch-icon.png, on white, as a phone shows a see-through
// icon on black.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

/** The sizes in favicon.ico: a tab's, a tab's on a sharp screen, and a desktop shortcut's. */
const ICO_SIZES = [16, 32, 48];

/**
 * `svg`, a logo of any shape, in the middle of a square box as wide or as
 * high as the logo is. Its size is its viewBox's, or its width and height.
 */
export function squared(svg) {
  const [tag] = /<svg\b[^>]*>/.exec(svg) ?? [];
  if (!tag) throw new Error("That file isn't an SVG.");
  const attribute = (name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
  const box = attribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number) ?? [0, 0, parseFloat(attribute("width")), parseFloat(attribute("height"))];
  const [, , width, height] = box;
  if (box.length !== 4 || !(width > 0) || !(height > 0))
    throw new Error("The logo's <svg> says no size: give it a viewBox.");
  const side = Math.max(width, height);
  const bare = tag.replace(/\s(x|y|width|height|viewBox)="[^"]*"/g, "");
  const placed = `x="${(side - width) / 2}" y="${(side - height) / 2}" width="${width}" height="${height}" viewBox="${box.join(" ")}"`;
  const logo = svg.slice(svg.indexOf(tag)).replace(tag, () => bare.replace("<svg", `<svg ${placed}`));
  return { side, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}">${logo.trim()}</svg>\n` };
}

/** An .ico holding `pngs`, each `size` pixels square: a header, an entry for each, then the pictures. */
export function ico(pngs) {
  const header = Buffer.alloc(6 + 16 * pngs.length);
  header.writeUInt16LE(1, 2); // An icon, not a cursor.
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  for (const [i, { size, png }] of pngs.entries()) {
    const at = 6 + 16 * i;
    header.writeUInt8(size, at);
    header.writeUInt8(size, at + 1);
    header.writeUInt16LE(1, at + 4); // Colour planes.
    header.writeUInt16LE(32, at + 6); // Bits a pixel.
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  }
  return Buffer.concat([header, ...pngs.map(({ png }) => png)]);
}

/** The four files of the logo `svg`, by name. */
export async function iconsFrom(svg) {
  const square = squared(svg);
  // Drawn at the size wanted, rather than made larger from a small drawing.
  const drawn = (size) =>
    sharp(Buffer.from(square.svg), { density: Math.min(2400, Math.max(1, (72 * size) / square.side)) }).resize(
      size,
      size,
    );
  const pngs = await Promise.all(ICO_SIZES.map(async (size) => ({ size, png: await drawn(size).png().toBuffer() })));
  return {
    "favicon.svg": Buffer.from(square.svg),
    "favicon-96x96.png": await drawn(96).png().toBuffer(),
    "favicon.ico": ico(pngs),
    "apple-touch-icon.png": await drawn(180).flatten({ background: "white" }).png().toBuffer(),
  };
}

async function main([logo, folder, ...rest]) {
  if (!logo || !folder || rest.length > 0) {
    console.error("Usage: npm run icons -- <logo.svg> <organisation's folder in public/>");
    process.exit(2);
  }
  if (!existsSync(join("public", folder, "images"))) throw new Error(`There's no public/${folder}/images.`);
  const to = join("public", folder, "images", "favicon");
  const icons = await iconsFrom(readFileSync(logo, "utf8"));
  mkdirSync(to, { recursive: true });
  for (const [name, file] of Object.entries(icons)) {
    writeFileSync(join(to, name), file);
    console.log(join(to, name));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

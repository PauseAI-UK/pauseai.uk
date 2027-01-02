#!/usr/bin/env node
// Makes the copies of March to Freeze AI's photos and logos that its page serves
// as they are, rather than through an image service that resizes each one
// as it's asked for (lib/content/safeai-us/photos.ts):
//
// - each hero, staircase and organiser's photo, and the film's still, AVIF and WebP, at the widths in WIDTHS,
//   which its place's `sizes` chooses between by the screen;
// - each group's logo, AVIF and WebP, at twice the height it's shown;
// - each hero photo's preview, the photo 24px wide, which fills its place,
//   a blur of it, until the photo has loaded.
//
//   npm run data:freeze-photos            # the copies missing, or older than their photo
//   npm run data:freeze-photos -- --all   # every copy again
//
// A photo `<name>.<ext>` in a folder of public/safeai-us/images/ gets
// `<name>-<width>.avif` and `<name>-<width>.webp` beside it, a logo
// `<name>-<height>h.avif` and `.webp`. The previews, a couple of hundred
// bytes each, go in lib/content/safeai-us/photo-previews.json, to be part of the
// page itself. Run it after adding or changing a photo, and commit what it
// writes (lib/content/safeai-us/photos.test.ts fails without). A changed photo
// takes a new name, as browsers keep these files for a week (netlify.toml).
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, parse } from "node:path";
import sharp from "sharp";

const ROOT = join("public", "safeai-us", "images");
const PREVIEWS = join("lib", "content", "safeai-us", "photo-previews.json");
const PREVIEW_WIDTH = 24;

/** Each folder of photos, and the widths its copies are made at. */
const WIDTHS = { hero: [800, 1600], staircase: [640, 1080], film: [720, 1600], organisers: [320] };
/** Each logo, and the height its copies are made at: twice the height it's shown at most. */
const LOGO_HEIGHTS = {
  "quitgpt-logo.png": 142,
  "stop-the-ai-race-logo.png": 166,
  "evitable-logo.png": 152,
  "ban-rsi-logo.png": 136,
  "irreplaceable-logo.png": 204,
};

const AVIF = { quality: 50, effort: 6 };
const WEBP = { quality: 78, effort: 6 };

const all = process.argv.includes("--all");
let made = 0;

/** Writes `to` from `from`, resized by `resize`, unless it's there and newer. */
async function copy(from, to, resize, format) {
  if (!all && existsSync(to) && statSync(to).mtimeMs >= statSync(from).mtimeMs) return;
  const image = sharp(from).resize({ ...resize, withoutEnlargement: true });
  const { size } = await (format === "avif" ? image.avif(AVIF) : image.webp(WEBP)).toFile(to);
  console.log(`${to}: ${Math.round(size / 1024)} KB`);
  made++;
}

/** The folder's photos: its files, without the copies made of them. */
const photosIn = (folder) =>
  readdirSync(folder)
    .filter((file) => /\.(jpe?g|png|avif)$/.test(file) && !/-\d+h?\.(avif|webp)$/.test(file))
    .sort();

const previews = {};
for (const [place, widths] of Object.entries(WIDTHS)) {
  const folder = join(ROOT, place);
  for (const file of photosIn(folder)) {
    const from = join(folder, file);
    const { name } = parse(file);
    for (const width of widths)
      for (const format of ["avif", "webp"])
        await copy(from, join(folder, `${name}-${width}.${format}`), { width }, format);
    if (place === "hero") {
      const preview = await sharp(from).resize({ width: PREVIEW_WIDTH }).webp({ quality: 40, effort: 6 }).toBuffer();
      previews[file] = preview.toString("base64");
    }
  }
}
for (const [file, height] of Object.entries(LOGO_HEIGHTS)) {
  const from = join(ROOT, "groups", file);
  const { name } = parse(file);
  for (const format of ["avif", "webp"])
    await copy(from, join(ROOT, "groups", `${name}-${height}h.${format}`), { height }, format);
}
writeFileSync(PREVIEWS, `${JSON.stringify(previews, null, 2)}\n`);
console.log(made === 0 ? "Every copy is there already." : `Made ${made} copies.`);
console.log(`Wrote each hero photo's preview to ${PREVIEWS}.`);

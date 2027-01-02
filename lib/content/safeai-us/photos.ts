// March to Freeze AI's photos and logos as its page serves them: copies made ahead
// of time (scripts/freeze-photos.mjs), straight from public/, which browsers
// keep for a week (netlify.toml), so nothing waits on an image service
// resizing them as they're asked for.
import previews from "./photo-previews.json";

/** A photo's ready-made copies: AVIF and WebP `srcset`s, the WebP its browser shows without either, and its preview, if it has one. */
export type ReadyPhoto = { avif: string; webp: string; src: string; preview?: string };

/** The widths a hero photo's copies are made at, a staircase photo's, the film's still's, and an organiser's, twice the width it's shown at most (scripts/freeze-photos.mjs). */
export const HERO_WIDTHS = [800, 1600];
export const STAIRCASE_WIDTHS = [640, 1080];
export const FILM_WIDTHS = [720, 1600];
export const ORGANISER_WIDTHS = [320];

const PREVIEWS: Record<string, string> = previews;

/** The copies of the photo at `path`, at `widths`, the widest its fallback. */
export function readyPhoto(path: string, widths: number[]): ReadyPhoto {
  const stem = path.replace(/\.\w+$/, "");
  const set = (format: string) => widths.map((width) => `${stem}-${width}.${format} ${width}w`).join(", ");
  const preview = PREVIEWS[path.split("/").pop()!];
  return {
    avif: set("avif"),
    webp: set("webp"),
    src: `${stem}-${widths.at(-1)}.webp`,
    ...(preview ? { preview: `url(data:image/webp;base64,${preview})` } : {}),
  };
}

/** A logo's copies, at `height`, twice the height it's shown at most. */
export function readyLogo(path: string, height: number): { avif: string; webp: string } {
  const stem = path.replace(/\.\w+$/, "");
  return { avif: `${stem}-${height}h.avif`, webp: `${stem}-${height}h.webp` };
}

import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { freezeHeroPhotos, freezeStaircasePhotos } from "./march";
import { HERO_WIDTHS, readyLogo, readyPhoto } from "./photos";

/** Every file a `srcset` names, without its widths. */
const files = (srcSet: string) => srcSet.split(", ").map((entry) => entry.split(" ")[0]);
const inPublic = (path: string) => existsSync(join("public", path));

describe("Safe AI Alliance US's ready-made photos", () => {
  it("are a photo's copies at each width, AVIF and WebP, the widest WebP its fallback", () => {
    expect(readyPhoto("/pauseai-uk/images/x/crowd.jpg", [640, 1080])).toEqual({
      avif: "/pauseai-uk/images/x/crowd-640.avif 640w, /pauseai-uk/images/x/crowd-1080.avif 1080w",
      webp: "/pauseai-uk/images/x/crowd-640.webp 640w, /pauseai-uk/images/x/crowd-1080.webp 1080w",
      src: "/pauseai-uk/images/x/crowd-1080.webp",
    });
  });

  it("give a hero photo its preview, written into the page", () => {
    const { preview } = readyPhoto(freezeHeroPhotos[0].src, HERO_WIDTHS);
    expect(preview).toMatch(/^url\(data:image\/webp;base64,[\w+/=]+\)$/);
  });

  it("are a logo's copies at a height", () => {
    expect(readyLogo("/pauseai-uk/images/x/logo.png", 176)).toEqual({
      avif: "/pauseai-uk/images/x/logo-176h.avif",
      webp: "/pauseai-uk/images/x/logo-176h.webp",
    });
  });

  it("are all made: run `npm run data:freeze-photos` after changing a photo", () => {
    const ready = [...freezeHeroPhotos.map(({ src }) => readyPhoto(src, HERO_WIDTHS)), ...freezeStaircasePhotos.flat()];
    const named = ready.flatMap(({ avif, webp, src }) => [...files(avif), ...files(webp), src]);
    expect(named.filter((path) => !inPublic(path))).toEqual([]);
  });
});

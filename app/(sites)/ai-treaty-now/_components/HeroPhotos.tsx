import { preload } from "react-dom";
import type { HeroPanel } from "@/lib/content/ai-treaty-now/march";
import { HERO_WIDTHS, readyPhoto } from "@/lib/content/ai-treaty-now/photos";
import styles from "../treaty.module.css";

/** How wide a panel is shown: half the window, on a phone as on a desktop. */
const SIZES = "50vw";

/**
 * Fades each photo in as it loads, over its preview. It's inline, above the
 * photos, so it's listening before the first of them arrives, and it starts
 * the fade with the browser's animation call, so the HTML React hydrates
 * against is the HTML the server sent. Without JavaScript the photos just
 * show. Load events don't bubble, so one listener on the document catches
 * them as they're captured; running it again does nothing.
 */
export const HERO_FADE_SCRIPT = `if(!window.treatyHeroFade){window.treatyHeroFade=true;document.addEventListener("load",function(event){var img=event.target;if(img.tagName==="IMG"&&img.closest("[data-hero-photos]"))img.animate([{opacity:0},{opacity:1}],{duration:380,easing:"ease-out"})},true)}`;

/**
 * A hero's photos in quarters, in place of its one photo: the first half of
 * them down the left, the rest down the right, with a line of the hero's
 * dark between them, the one down the middle slanting. Each shows the part
 * of its photo at its `position`, from its ready-made copies, the size its
 * screen needs of them fetched first thing, and its preview, a blur of it,
 * in its place until it has loaded.
 */
export default function HeroPhotos({ photos }: { photos: HeroPanel[] }) {
  const panels = photos.map(({ src, position }) => ({ src, position, ready: readyPhoto(src, HERO_WIDTHS) }));
  for (const { ready } of panels)
    preload(ready.src.replace(/\.webp$/, ".avif"), {
      as: "image",
      type: "image/avif",
      imageSrcSet: ready.avif,
      imageSizes: SIZES,
      fetchPriority: "high",
    });
  const half = Math.ceil(panels.length / 2);
  return (
    <div className={styles["hero-photos"]} data-hero-photos="">
      <script dangerouslySetInnerHTML={{ __html: HERO_FADE_SCRIPT }} />
      {[panels.slice(0, half), panels.slice(half)].map((column, side) => (
        <div key={side} className={styles["hero-column"]}>
          {column.map(({ src, position, ready }) => (
            <div key={src} className={styles["hero-panel"]}>
              <picture style={{ backgroundImage: ready.preview, backgroundPosition: position }}>
                <source type="image/avif" srcSet={ready.avif} sizes={SIZES} />
                <img
                  src={ready.src}
                  srcSet={ready.webp}
                  sizes={SIZES}
                  alt=""
                  fetchPriority="high"
                  decoding="async"
                  style={{ objectPosition: position }}
                />
              </picture>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

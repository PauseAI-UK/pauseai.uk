import Image from "next/image";
import type { CSSProperties } from "react";
import type { ReadyPhoto } from "@/lib/content/ai-treaty-now/photos";
import { m } from "./classes";

/*
 * The photo staircase, as on the roll-up banner: four columns of two photos
 * from earlier protests, each column a step higher than the one before,
 * rising across an orange band and running off both edges. They're there for
 * the feel of the march, so they're hidden from screen readers. On a phone
 * the last column goes, so the photos stay large enough to make out. Each
 * march passes its own, each a path, resized as it's asked for, or a
 * photo's ready-made copies, served as they are.
 */

/*
 * Coverage of the protests and of the movement, which each march passes:
 * each outlet's wordmark in the body text's grey, linked to a story.
 * `logo` is the wordmark's path, `h` its height, set by eye so wide and
 * stacked marks weigh the same, and `phoneH` its height on a phone.
 */
export type PressStory = {
  outlet: string;
  href: string;
  logo: string;
  width: number;
  height: number;
  h: number;
  phoneH: number;
};

/** A staircase photo's path, or its ready-made copies' fallback, to key it by. */
const photoKey = (photo: string | ReadyPhoto) => (typeof photo === "string" ? photo : photo.src);

/** How wide a staircase photo is shown: about a third of the window, or more on a phone, which has three columns of it. */
const STAIRCASE_SIZES = "(max-width: 767px) 42vw, 30vw";

/** The photo staircase, and in its corner the press that has covered our protests. */
export default function SignupPhotos({ photos, press }: { photos: (string | ReadyPhoto)[][]; press: PressStory[] }) {
  return (
    <section className={m("staircase-band")} aria-labelledby="press-title">
      <div className={m("staircase")} aria-hidden="true">
        <div className={m("staircase-stripe")} />
        <div className={m("staircase-photos")}>
          {photos.map((column) => (
            <div className={m("staircase-column")} key={photoKey(column[0])}>
              {column.map((photo) => (
                <div className={m("staircase-photo")} key={photoKey(photo)}>
                  {typeof photo === "string" ? (
                    <Image src={photo} alt="" fill sizes={STAIRCASE_SIZES} />
                  ) : (
                    <picture>
                      <source type="image/avif" srcSet={photo.avif} sizes={STAIRCASE_SIZES} />
                      <img
                        src={photo.src}
                        srcSet={photo.webp}
                        sizes={STAIRCASE_SIZES}
                        alt=""
                        loading="lazy"
                        decoding="async"
                      />
                    </picture>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className={`container ${m("press")}`}>
        <p className={m("press-line")} id="press-title">
          When we march together, newspapers around the world cover our demonstrations
        </p>
        <ul className={m("press-logos")}>
          {press.map((item) => (
            <li key={item.href}>
              <a href={item.href} target="_blank" rel="noreferrer">
                <Image
                  className={m("press-logo")}
                  src={item.logo}
                  alt={item.outlet}
                  width={item.width}
                  height={item.height}
                  style={{ "--logo-h": `${item.h}px`, "--logo-phone-h": `${item.phoneH}px` } as CSSProperties}
                />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

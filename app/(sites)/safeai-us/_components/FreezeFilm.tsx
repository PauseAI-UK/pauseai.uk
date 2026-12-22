"use client";

import { useEffect, useRef } from "react";
import { freezeSite } from "@/lib/content/safeai-us/march";
import { FILM_WIDTHS, readyPhoto } from "@/lib/content/safeai-us/photos";
import { ALLIANCE_FILES, ALLIANCE_IMAGES } from "@/lib/site-hosts";
import styles from "../freeze.module.css";

const FILM = `${ALLIANCE_FILES}/videos/march-to-freeze-ai`;
const STILL = readyPhoto(`${ALLIANCE_IMAGES}/film/march-to-freeze-ai.jpg`, FILM_WIDTHS);
/** How wide the film is shown: the page's width on a phone, less its margins, up to 960px. */
const SIZES = "(max-width: 1008px) calc(100vw - 48px), 960px";

/** A see-through pixel, as the film's `poster`: without one Chrome covers the still in grey. */
const SEE_THROUGH = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * The march's film, its captions drawn in. It plays by itself, without
 * sound, once half of it is on screen, and pauses when it's scrolled away,
 * to carry on when it's back. One the visitor paused stays paused, and one
 * they turned the sound on for plays on out of sight. For a visitor who
 * asked for less motion, or in a browser that won't start a film by itself,
 * it waits to be played.
 *
 * Nothing of the film loads before it plays. Its first frame, a photo
 * behind it that loads as it's scrolled near, shows until then, rather than
 * as the video's `poster`, which would load with the page.
 */
export default function FreezeFilm() {
  const film = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = film.current!;
    // A browser with IntersectionObserver turned off leaves the film to be played.
    if (typeof IntersectionObserver === "undefined") return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let waiting = true;
    const watch = new IntersectionObserver(
      ([seen]) => {
        if (seen.isIntersecting) {
          // A browser that refuses leaves the film with its play button.
          if (waiting) video.play().catch(() => {});
          waiting = false;
        } else if (video.muted && !video.paused) {
          waiting = true;
          video.pause();
        }
      },
      { threshold: 0.5 },
    );
    watch.observe(video);
    return () => watch.disconnect();
  }, []);
  return (
    <div className={styles.film}>
      <picture>
        <source type="image/avif" srcSet={STILL.avif} sizes={SIZES} />
        <img src={STILL.src} srcSet={STILL.webp} sizes={SIZES} alt="" loading="lazy" decoding="async" />
      </picture>
      <video
        ref={film}
        poster={SEE_THROUGH}
        aria-label={freezeSite.name}
        controls
        muted
        playsInline
        preload="none"
        data-plays-itself=""
      >
        <source src={`${FILM}-720p.mp4`} type="video/mp4" media="(max-width: 767px)" />
        <source src={`${FILM}-1080p.mp4`} type="video/mp4" />
      </video>
    </div>
  );
}

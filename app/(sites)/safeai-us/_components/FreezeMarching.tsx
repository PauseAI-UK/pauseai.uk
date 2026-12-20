import type { CSSProperties } from "react";
import { readyLogo } from "@/lib/content/safeai-us/photos";
import { ALLIANCE_IMAGES } from "@/lib/site-hosts";
import styles from "../freeze.module.css";

/**
 * The groups marching, each by its logo, drawn on black, its size, and how
 * tall it's shown on a desktop and on a phone, so they look a match: QuitGPT's has a
 * wide margin of black, and Stop the AI Race's is square. Each links to its group’s site.
 * A logo drawn as pixels is served as its ready-made copies, at twice its
 * height shown (scripts/freeze-photos.mjs); one drawn as an SVG, as it is.
 */
const GROUPS: {
  name: string;
  src: string;
  width: number;
  height: number;
  shown: number;
  phone: number;
  href: string;
}[] = [
  {
    name: "QuitGPT",
    href: "https://quitgpt.org",
    src: `${ALLIANCE_IMAGES}/groups/quitgpt-logo.png`,
    width: 706,
    height: 240,
    shown: 88,
    phone: 52,
  },
  {
    name: "Stop the AI Race",
    href: "https://stoptherace.ai/",
    src: `${ALLIANCE_IMAGES}/groups/stop-the-ai-race-logo.png`,
    width: 400,
    height: 400,
    shown: 120,
    phone: 84,
  },
  {
    name: "Humans in Control",
    href: "https://humansincontrol.org",
    src: `${ALLIANCE_IMAGES}/groups/humans-in-control-logo.svg`,
    width: 1016,
    height: 256,
    shown: 52,
    phone: 44,
  },
  {
    name: "Ban RSI",
    href: "https://banrsi.ai",
    src: `${ALLIANCE_IMAGES}/groups/ban-rsi-logo.png`,
    width: 416,
    height: 196,
    shown: 76,
    phone: 56,
  },
  {
    name: "PauseAI",
    href: "https://pauseai.info",
    src: `${ALLIANCE_IMAGES}/groups/pauseai-logo.svg`,
    width: 1154,
    height: 312,
    shown: 50,
    phone: 38,
  },
];

/**
 * Who's marching: the groups behind the March to Freeze AI, by their
 * logos alone, on a black band under the hero, as most of the logos are
 * drawn on black.
 */
export default function FreezeMarching() {
  return (
    <section id="marching" className={styles["logo-band"]} aria-label="Who’s marching">
      <div className="container">
        <ul className={styles.groups}>
          {GROUPS.map(({ name, src, width, height, shown, phone, href }) => (
            <li key={name} style={{ "--logo-h": `${shown}px`, "--logo-phone-h": `${phone}px` } as CSSProperties}>
              <a href={href} target="_blank" rel="noreferrer" className={styles["group-link"]}>
                {src.endsWith(".svg") ? (
                  // eslint-disable-next-line @next/next/no-img-element -- an SVG, which next/image would serve as it is anyway
                  <img
                    src={src}
                    alt={name}
                    width={width}
                    height={height}
                    className={styles["group-logo"]}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <picture>
                    <source type="image/avif" srcSet={readyLogo(src, shown * 2).avif} />
                    <img
                      src={readyLogo(src, shown * 2).webp}
                      alt={name}
                      width={width}
                      height={height}
                      className={styles["group-logo"]}
                      loading="lazy"
                      decoding="async"
                    />
                  </picture>
                )}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

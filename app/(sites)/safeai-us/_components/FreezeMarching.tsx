import type { CSSProperties } from "react";
import { readyLogo } from "@/lib/content/safeai-us/photos";
import { ALLIANCE_IMAGES } from "@/lib/site-hosts";
import styles from "../freeze.module.css";
import FreezeFilm from "./FreezeFilm";

/**
 * The groups marching, each by its logo, drawn on black, its size, and how
 * tall it's shown on a desktop and on a phone. Each links to its group’s
 * site. No logo has a margin in its file, so the gaps between them are even.
 * Their order and sizes make each row the same on its left as on its right:
 * each logo is as wide as the one across from it, and the narrowest is in
 * the middle. On a phone the rows are QuitGPT and Humans in Control; Stop
 * the AI Race, Evitable and Irreplaceable; and Ban RSI and PauseAI, by
 * `phoneOrder`, in which a row ends at 2 and at 6.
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
  phoneOrder: number;
  href: string;
}[] = [
  {
    name: "QuitGPT",
    href: "https://quitgpt.org",
    src: `${ALLIANCE_IMAGES}/groups/quitgpt-logo.png`,
    width: 607,
    height: 195,
    shown: 71,
    phone: 49,
    phoneOrder: 1,
  },
  {
    name: "Stop the AI Race",
    href: "https://stoptherace.ai/",
    src: `${ALLIANCE_IMAGES}/groups/stop-the-ai-race-logo.png`,
    width: 329,
    height: 274,
    shown: 83,
    phone: 66,
    phoneOrder: 3,
  },
  {
    name: "Irreplaceable",
    href: "https://irreplaceable.org",
    src: `${ALLIANCE_IMAGES}/groups/irreplaceable-logo.png`,
    width: 786,
    height: 800,
    shown: 102,
    phone: 80,
    phoneOrder: 5,
  },
  {
    name: "Humans in Control",
    href: "https://humansincontrol.org",
    src: `${ALLIANCE_IMAGES}/groups/humans-in-control-logo.svg`,
    width: 1016,
    height: 256,
    shown: 56,
    phone: 38,
    phoneOrder: 1,
  },
  {
    name: "Ban RSI",
    href: "https://banrsi.ai",
    src: `${ALLIANCE_IMAGES}/groups/ban-rsi-logo.png`,
    width: 377,
    height: 156,
    shown: 68,
    phone: 54,
    phoneOrder: 7,
  },
  {
    name: "Evitable",
    href: "https://evitable.com",
    src: `${ALLIANCE_IMAGES}/groups/evitable-logo.png`,
    width: 202,
    height: 236,
    shown: 76,
    phone: 46,
    phoneOrder: 4,
  },
  {
    name: "PauseAI",
    href: "https://pauseai.info",
    src: `${ALLIANCE_IMAGES}/groups/pauseai-logo.svg`,
    width: 1154,
    height: 312,
    shown: 45,
    phone: 35,
    phoneOrder: 7,
  },
];

/**
 * Who's marching: the groups behind the March to Freeze AI, by their
 * logos alone, on a black band under the hero, as most of the logos are
 * drawn on black, with the march’s film above them.
 */
export default function FreezeMarching() {
  return (
    <section id="marching" className={styles["logo-band"]} aria-label="Who’s marching">
      <div className="container">
        <FreezeFilm />
        <ul className={styles.groups}>
          {GROUPS.map(({ name, src, width, height, shown, phone, phoneOrder, href }) => (
            <li
              key={name}
              style={
                { "--logo-h": `${shown}px`, "--logo-phone-h": phone, "--logo-phone-order": phoneOrder } as CSSProperties
              }
            >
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

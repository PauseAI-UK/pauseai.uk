import type { CSSProperties } from "react";
import { readyLogo } from "@/lib/content/ai-treaty-now/photos";
import { TREATY_IMAGES } from "@/lib/site-hosts";
import styles from "../treaty.module.css";

/**
 * The groups marching, each by its logo, drawn on black, its size, and how
 * tall it's shown on a desktop and on a phone, so they look a match: QuitGPT's has a
 * wide margin of black, and Stop the AI Race's is square. AI Treaty Now's,
 * the march's own, is the one in the middle. Each links to its group’s site.
 * A logo drawn as pixels is served as its ready-made copies, at twice its
 * height shown (scripts/treaty-photos.mjs); one drawn as an SVG, as it is.
 */
const GROUPS: {
  name: string;
  src: string;
  width: number;
  height: number;
  shown: number;
  phone: number;
  href: string;
  own?: boolean;
}[] = [
  {
    name: "QuitGPT",
    href: "https://quitgpt.org",
    src: `${TREATY_IMAGES}/groups/quitgpt-logo.png`,
    width: 706,
    height: 240,
    shown: 88,
    phone: 52,
  },
  {
    name: "Stop the AI Race",
    href: "https://stoptherace.ai/",
    src: `${TREATY_IMAGES}/groups/stop-the-ai-race-logo.png`,
    width: 400,
    height: 400,
    shown: 120,
    phone: 84,
  },
  {
    name: "AI Treaty Now",
    href: "https://aitreaty.now",
    src: `${TREATY_IMAGES}/logo/AI-Treaty-Now-Logo-Dark.svg`,
    width: 288,
    height: 203,
    shown: 104,
    phone: 84,
    own: true,
  },
  {
    name: "Ban RSI",
    href: "https://banrsi.ai",
    src: `${TREATY_IMAGES}/groups/ban-rsi-logo.png`,
    width: 416,
    height: 196,
    shown: 76,
    phone: 56,
  },
  {
    name: "PauseAI",
    href: "https://pauseai.info",
    src: `${TREATY_IMAGES}/groups/pauseai-logo.svg`,
    width: 1154,
    height: 312,
    shown: 56,
    phone: 38,
  },
];

/**
 * Who's marching: the groups behind the March for an AI Treaty, by their
 * logos alone, on a black band under the hero, as most of the logos are
 * drawn on black.
 */
export default function TreatyMarching() {
  return (
    <section id="marching" className={styles["logo-band"]} aria-label="Who’s marching">
      <div className="container">
        <ul className={styles.groups}>
          {GROUPS.map(({ name, src, width, height, shown, phone, href, own }) => (
            <li
              key={name}
              className={own ? styles["own-group"] : undefined}
              style={{ "--logo-h": `${shown}px`, "--logo-phone-h": `${phone}px` } as CSSProperties}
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

"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { m } from "../../_components/classes";
import { freezeMarch } from "@/lib/content/safeai-us/march";
import { ALLIANCE_IMAGES } from "@/lib/site-hosts";
import styles from "../freeze.module.css";

/**
 * The march page's sections, each by its heading's words or name, and the
 * place it starts, on the march's page, so they lead there from any of its
 * site's pages, its contact preferences too. The form comes last, as
 * a pill.
 */
const SECTIONS: [href: string, label: string][] = [
  ["#case-title", "Why we’re marching"],
  ["#marching", "Who’s marching"],
  ["#demand-title", "What we want"],
  ["#on-the-day", "On the day"],
];

/**
 * The March to Freeze AI's bar across the top of the page: its logo, a link
 * to the top of its page, and links to the page's sections at the other
 * end, the form's as a pill in its blue. On a page with the hero it's out
 * of sight until the hero's title has gone up off the screen, when it
 * drops in.
 */
export default function FreezeHeader() {
  const [past, setPast] = useState(false);
  const path = usePathname();
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    // The hero is the page's, not the bar's, so it's found from the page the bar is on, and only watched.
    const title = bar.current!.closest("body")!.querySelector(`.${m("hero-title")}`);
    if (!title) return;
    const watch = new IntersectionObserver(([seen]) =>
      setPast(!seen.isIntersecting && seen.boundingClientRect.top < 0),
    );
    watch.observe(title);
    return () => watch.disconnect();
  }, [path]);
  return (
    <header ref={bar} className={`${styles.header} ${past ? styles["header-shown"] : ""}`}>
      <div className={`container ${styles["header-bar"]}`}>
        <a href={freezeMarch.path} className={styles.logo}>
          {/* eslint-disable-next-line @next/next/no-img-element -- an SVG, which next/image would serve as it is anyway */}
          <img src={`${ALLIANCE_IMAGES}/freeze-ai-logo.svg`} alt={freezeMarch.name} width={46} height={46} />
        </a>
        <nav aria-label="On this page" className={styles["header-links"]}>
          {SECTIONS.map(([href, label]) => (
            <a key={href} href={`${freezeMarch.path}${href}`}>
              {label}
            </a>
          ))}
        </nav>
        <a href={`${freezeMarch.path}#register`} className={styles["header-pill"]}>
          Register
        </a>
      </div>
    </header>
  );
}

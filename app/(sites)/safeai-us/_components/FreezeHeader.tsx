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

/** The Freeze AI logo, the site's icon as a picture. */
const LOGO = `${ALLIANCE_IMAGES}/favicon/favicon.svg`;

/**
 * The March to Freeze AI's bar across the top of the page: the Freeze AI
 * logo and its name, a link to the top of its page, and links to the
 * page's sections, the form's as a pill in its blue.
 */
export default function FreezeHeader() {
  return (
    <header className={styles.header}>
      <div className={`container ${styles["header-bar"]}`}>
        <a href={freezeMarch.path} className={styles.name}>
          {/* eslint-disable-next-line @next/next/no-img-element -- an SVG, which next/image would serve as it is anyway */}
          <img src={LOGO} alt="" width={44} height={44} className={styles["name-logo"]} />
          {freezeMarch.name}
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

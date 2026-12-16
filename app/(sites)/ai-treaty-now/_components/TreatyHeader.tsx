import Image from "next/image";
import { treatyMarch } from "@/lib/content/ai-treaty-now/march";
import { TREATY_IMAGES } from "@/lib/site-hosts";
import styles from "../treaty.module.css";

/**
 * The march page's sections, each by its heading's words or name, and the
 * place it starts, on the march's page, so they lead there from any of AI
 * Treaty Now's pages, its contact preferences too. The form comes last, as
 * a pill.
 */
const SECTIONS: [href: string, label: string][] = [
  ["#case-title", "Why we’re marching"],
  ["#marching", "Who’s marching"],
  ["#demand-title", "What we want"],
  ["#on-the-day", "On the day"],
];

/**
 * The March for an AI Treaty's bar across the top of the page: its logo,
 * a link to the top of its page, and links to the page's sections, the
 * form's as a pill in its blue.
 */
export default function TreatyHeader() {
  return (
    <header className={styles.header}>
      <div className={`container ${styles["header-bar"]}`}>
        <a href={treatyMarch.path}>
          <Image
            src={`${TREATY_IMAGES}/logo/AI-Treaty-Now-Wide-Logo.svg`}
            alt="AI Treaty Now"
            width={361}
            height={144}
            className={styles.logo}
            loading="eager"
            fetchPriority="high"
          />
        </a>
        <nav aria-label="On this page" className={styles["header-links"]}>
          {SECTIONS.map(([href, label]) => (
            <a key={href} href={`${treatyMarch.path}${href}`}>
              {label}
            </a>
          ))}
        </nav>
        <a href={`${treatyMarch.path}#register`} className={styles["header-pill"]}>
          Register
        </a>
      </div>
    </header>
  );
}

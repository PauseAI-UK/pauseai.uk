import type { ReactNode } from "react";
import styles from "./SplitHero.module.css";

/**
 * The top of a page as two columns, its words and buttons beside a picture,
 * which go one above the other on a phone.
 */
export default function SplitHero({
  title,
  lede,
  picture,
  smallTitle,
  children,
}: {
  /** The page's `<h1>`. */
  title: ReactNode;
  /** A sentence under the title. */
  lede?: ReactNode;
  /** Beside the words, in the hero's frame: something that fills it, which rounds its own corners with `border-radius: inherit`. */
  picture: ReactNode;
  /** A smaller title, for one that's a sentence. */
  smallTitle?: boolean;
  /** Under the title and lede: the buttons. */
  children: ReactNode;
}) {
  return (
    <section className={styles.hero}>
      <div className={`container ${styles.grid}`}>
        <div>
          <h1 className={smallTitle ? `${styles.title} ${styles.smallTitle}` : styles.title}>{title}</h1>
          {lede && <p className={styles.lede}>{lede}</p>}
          {children}
        </div>
        <div className={styles.frame}>{picture}</div>
      </div>
    </section>
  );
}

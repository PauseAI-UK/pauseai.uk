import Image from "next/image";
import type { HeroPanel } from "@/lib/content/treaty-march";
import styles from "../treaty.module.css";

/**
 * A hero's photos in quarters, in place of its one photo: the first half of
 * them down the left, the rest down the right, with a line of the hero's
 * dark between them, the one down the middle slanting. Each shows the part
 * of its photo at its `position`.
 */
export default function HeroPhotos({ photos }: { photos: HeroPanel[] }) {
  const half = Math.ceil(photos.length / 2);
  return (
    <div className={styles["hero-photos"]}>
      {[photos.slice(0, half), photos.slice(half)].map((column, side) => (
        <div key={side} className={styles["hero-column"]}>
          {column.map(({ src, position }) => (
            <div key={src} className={styles["hero-panel"]}>
              <Image src={src} alt="" fill sizes="50vw" priority style={{ objectPosition: position }} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

import Image from "next/image";
import styles from "./pausecon.module.css";

/** Photos of the protest at PauseCon Brussels 2026: the whole crowd, people holding up their signs, and one man cheering. */
const PHOTOS = ["brussels-2026-protest-banner", "brussels-2026-protest-signs", "brussels-2026-protest-cheering"];

/**
 * A strip of photos across the page, edge to edge with no words, between
 * two bands: three of the last PauseCon's protest. They're there for the
 * look of the page, as the photos over What to expect are, so a screen
 * reader passes them by.
 */
export default function PauseConPhotos() {
  return (
    <div className={styles.photoStrip}>
      {PHOTOS.map((photo) => (
        <Image key={photo} src={`/images/pausecon/${photo}.jpg`} alt="" width={1200} height={800} sizes="34vw" />
      ))}
    </div>
  );
}

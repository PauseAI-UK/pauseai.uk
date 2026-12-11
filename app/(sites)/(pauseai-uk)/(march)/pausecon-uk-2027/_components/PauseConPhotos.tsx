import Image from "next/image";
import styles from "./pausecon.module.css";

/** Photos of people at past PauseCons: a group talking, a conversation, and the microphone passed to someone in the audience. */
const PHOTOS = ["london-2025-group-talking", "brussels-2026-conversation", "london-2025-passing-the-mic"];

/**
 * A strip of photos across the page, edge to edge with no words, between
 * two bands: three of people at past PauseCons, working and talking together. They're there for the
 * look of the page, as the photos over What to expect are, so a screen
 * reader passes them by.
 */
export default function PauseConPhotos() {
  return (
    <div className={styles.photoStrip}>
      {PHOTOS.map((photo) => (
        <Image
          key={photo}
          src={`/pauseai-uk/images/pausecon/${photo}.jpg`}
          alt=""
          width={1200}
          height={800}
          sizes="34vw"
        />
      ))}
    </div>
  );
}

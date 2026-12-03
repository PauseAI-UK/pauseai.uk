import Image from "next/image";
import styles from "./pausecon.module.css";

/** Photos of the protest at PauseCon Brussels 2026, with what each shows for someone who can't see it. */
const PHOTOS = [
  {
    photo: "brussels-2026-protest-banner",
    alt: "⁂ Dozens of PauseAI supporters with a PauseAI banner and signs, outside the European Parliament in Brussels",
  },
  {
    photo: "brussels-2026-protest-pause-now",
    alt: "⁂ Two people in PauseAI T-shirts smiling and holding up Pause Now signs, the European Parliament behind them",
  },
  {
    photo: "brussels-2026-protest-cheering",
    alt: "⁂ A man cheering and holding a PauseAI placard above his head, other protesters with signs behind him",
  },
];

/** A strip of photos across the page, edge to edge with no words, between two bands: three of the last PauseCon's protest. */
export default function PauseConPhotos() {
  return (
    <div className={styles.photoStrip}>
      {PHOTOS.map(({ photo, alt }) => (
        <Image key={photo} src={`/images/pausecon/${photo}.jpg`} alt={alt} width={1200} height={800} sizes="34vw" />
      ))}
    </div>
  );
}

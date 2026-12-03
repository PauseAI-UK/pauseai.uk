import Image from "next/image";
import styles from "./pausecon.module.css";

/** Photos of the protest at PauseCon Brussels 2026, with what each shows for someone who can't see it. */
const PHOTOS = [
  {
    photo: "brussels-2026-protest-banner",
    alt: "⁂ Dozens of PauseAI supporters with a PauseAI banner and signs, outside the European Parliament in Brussels",
  },
  {
    photo: "brussels-2026-protest-megaphone",
    alt: "⁂ A woman in a PauseAI T-shirt speaking through a megaphone in front of a PauseAI banner",
  },
  {
    photo: "brussels-2026-protest-signs",
    alt: "⁂ Protesters holding PauseAI signs in the air, shouting",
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

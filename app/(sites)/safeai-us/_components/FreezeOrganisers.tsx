import { m } from "../../_components/classes";
import Marker from "../../_components/Marker";
import { freezeOrganisers } from "@/lib/content/safeai-us/march";
import styles from "../freeze.module.css";

/** Meet the organisers: who organises the marches, each under where they do, by their photo and name. */
export default function FreezeOrganisers() {
  return (
    <section id="organisers" className={m("band")} aria-labelledby="organisers-title">
      <div className={`container ${m("split")}`}>
        <h2 className={m("heading")} id="organisers-title">
          <Marker type="highlight">Meet the organisers</Marker>
        </h2>
        <ul className={styles.organisers}>
          {freezeOrganisers.map(({ name, place, photo }) => (
            <li key={name} className={styles.organiser}>
              <h3 className={styles["organiser-place"]}>{place}</h3>
              <picture>
                <source type="image/avif" srcSet={photo.avif} sizes="160px" />
                <img
                  src={photo.src}
                  alt=""
                  width={320}
                  height={320}
                  className={styles["organiser-photo"]}
                  loading="lazy"
                  decoding="async"
                />
              </picture>
              <p className={styles["organiser-name"]}>{name}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

import Link from "next/link";
import { anchor, exampleKey } from "./anchors";
import GallerySections from "./GallerySections";
import type { Example, Group } from "./types";
import styles from "./Gallery.module.css";

/**
 * One group's page: a way back to the index, a link to each component, then
 * every component and its variants, or one alone (GallerySections). The
 * storyboard pictures each component's section, alone
 * (tests/storyboard/gallery.spec.ts).
 */
export default function GalleryGroup({ group, browser = false }: { group: Group; browser?: boolean }) {
  return (
    <main className={`${styles.gallery} ${styles.group}`} data-gallery-group={group.id}>
      <div className="container">
        <Link className={styles.back} href="/gallery">
          ← Component gallery
        </Link>
        <h1 className={styles.title}>{group.title}</h1>
        <nav className={styles.index} aria-label="Components">
          {group.examples.map((example) => (
            <a key={example.file + example.name} href={`#${anchor(group.id, exampleKey(group, example))}`}>
              {example.name}
            </a>
          ))}
        </nav>
      </div>
      <GallerySections
        sections={group.examples.map((example) => ({
          id: anchor(group.id, exampleKey(group, example)),
          section: <ExampleSection group={group} example={example} browser={browser} />,
        }))}
      />
    </main>
  );
}

/** A component's section: its name and file, then each of its variants, under its label. */
function ExampleSection({ group, example, browser }: { group: Group; example: Example; browser: boolean }) {
  return (
    <section id={anchor(group.id, exampleKey(group, example))} className={styles.example}>
      <div className="container">
        <h2 className={styles.name}>
          {example.name} <span className={styles.file}>{example.file}</span>
        </h2>
      </div>
      {example.variants
        .filter((variant) => !(browser && variant.server))
        .map((variant) => (
          <div
            key={variant.label}
            id={anchor(group.id, exampleKey(group, example), variant.label)}
            className={styles.variant}
            data-gallery-variant={`${example.name}: ${variant.label}`}
          >
            <div className="container">
              <p className={styles.label}>{variant.label}</p>
            </div>
            <div className={styles.stage}>{variant.render()}</div>
          </div>
        ))}
    </section>
  );
}

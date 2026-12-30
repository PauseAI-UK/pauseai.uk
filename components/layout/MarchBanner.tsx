"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import type { MarchBannerSays } from "@/lib/content/pauseai-uk/march";
import styles from "./MarchBanner.module.css";

/** Where it doesn't show: pages someone comes to for one thing, which it would only push down. */
const QUIET = ["/contact-preferences", "/donate"];

/** The date only matters once per page load, so there's nothing to subscribe to. */
function noSubscription() {
  return () => {};
}

/**
 * A strip under the header of the public pages until the march is over, but
 * for those in QUIET: when and where it is, its name, and Register, all to
 * its sign-up. What it says is handed to it (marchBanner), so the browser
 * isn't sent every march's facts on every page.
 */
export default function MarchBanner({ name, when, href, until }: MarchBannerSays) {
  // The date is checked in the browser, since a page built before the march
  // would otherwise keep the banner until it's rebuilt. The server always
  // renders it, so hydration matches either way.
  const toCome = useSyncExternalStore(
    noSubscription,
    () => new Date() < new Date(until),
    () => true,
  );
  const path = usePathname();
  if (!toCome || QUIET.some((quiet) => path.startsWith(quiet))) return null;

  return (
    <aside className={styles.banner} aria-label={name}>
      <div className={styles.inner}>
        <Link href={href} className={styles.link}>
          <span className={styles.when}>{when}</span>
          <span className={styles.name}>{name}</span>
        </Link>
        <Link href={href} className={styles.register}>
          Register &rarr;
        </Link>
      </div>
    </aside>
  );
}

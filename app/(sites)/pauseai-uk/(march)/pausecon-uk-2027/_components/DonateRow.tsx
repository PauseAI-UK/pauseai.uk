"use client";

import { PAUSECON_URL } from "@/lib/content/pauseai-uk/donate";
import { openInNewWindow } from "@/lib/navigate.client";
import { m } from "../../../../_components/classes";
import styles from "./pausecon.module.css";

/**
 * The donation PauseCon suggests towards a stay, in a page's own words, and
 * its button at their end, which opens Stripe's page for PauseCon in a new window so the
 * page stays as it was. A button rather than a link to Stripe, as Google
 * Analytics records clicks on links that leave the site, and who donates is
 * no business of its.
 */
export default function DonateRow({ body, button }: { body: string; button: string }) {
  return (
    <div className={styles.donateRow}>
      <p>{body}</p>
      <button type="button" className={m("btn btn-light")} onClick={() => openInNewWindow(PAUSECON_URL)}>
        {button}
      </button>
    </div>
  );
}

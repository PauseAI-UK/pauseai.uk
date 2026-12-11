import type { ReactNode } from "react";
import { ButtonAnchor } from "@/components/ui/Button";
import MovedOnNotice from "./MovedOnNotice";
import styles from "./CampaignHero.module.css";

/**
 * The heading band at the top of a campaign's pages. A `step` (writing the
 * letter, its preview, "sent") sets its heading and what follows in one
 * centred column, the letter's width. `alone` is a heading with nothing
 * under it, the form's band next, so there's no room below it.
 */
export function HeroBand({
  step = false,
  alone = false,
  children,
}: {
  step?: boolean;
  alone?: boolean;
  children: ReactNode;
}) {
  const className = [styles.hero, step && styles.step, alone && styles.alone].filter(Boolean).join(" ");
  return (
    <section className={className}>
      <div className="container">{step ? <div className={styles.column}>{children}</div> : children}</div>
    </section>
  );
}

/** A campaign page's heading, with a button down to the form. */
export default function CampaignHero({ title, campaignSlug }: { title: string; campaignSlug: string }) {
  return (
    <HeroBand>
      <MovedOnNotice campaignSlug={campaignSlug} />
      <h1>{title}</h1>
      <p className={styles.ctaRow}>
        <ButtonAnchor variant="primary" href="#email-your-mp">
          Email your MP &rarr;
        </ButtonAnchor>
      </p>
    </HeroBand>
  );
}

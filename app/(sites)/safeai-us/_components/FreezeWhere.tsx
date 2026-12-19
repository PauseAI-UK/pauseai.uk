"use client";

import { useId } from "react";
import { freezeChoiceCopy, freezeLozengeNames } from "@/lib/content/safeai-us/march";
import { FREEZE_LOZENGES, FREEZE_SIGNUPS, isForAMarch, startsIn } from "@/lib/events/freeze-signups";
import styles from "../freeze.module.css";
import { useFreezeChoice } from "./FreezeChoice";
import FreezeMarchPage from "./FreezeMarchPage";

/**
 * The hero's choice of where to march, in place of a hero's buttons: the
 * form's question over the form's lozenges (FREEZE_LOZENGES), each a link
 * down to the form, which makes that choice on it as it goes
 * (FreezeChoice). A march's is filled, and one for no march outlined in
 * white. One for a march another organisation holds has a link to its
 * own page too (FreezeMarchPage).
 */
export default function FreezeWhere() {
  const [, choose] = useFreezeChoice();
  const question = useId();
  return (
    <div className={styles["hero-where"]} role="group" aria-labelledby={question}>
      <p id={question} className={styles["hero-question"]}>
        {freezeChoiceCopy.where}
      </p>
      <div className={styles.lozenges}>
        {FREEZE_LOZENGES.map((each, at) => {
          const look = `${styles.lozenge} ${styles["lozenge-large"]} ${isForAMarch(each) ? styles["lozenge-filled"] : styles["lozenge-light"]}`;
          const go = () => choose({ lozenge: at, country: startsIn(each) });
          const page = isForAMarch(each) ? FREEZE_SIGNUPS[each.places[0].signup].marchPage : null;
          // A link can't hold another, so one with a link to its march's own page is the lozenge's shape around two
          // links: down to the form, over the whole lozenge, and that page's, over it.
          return page === null ? (
            <a key={each.id} href="#register" className={look} onClick={go}>
              {freezeLozengeNames[each.id]}
            </a>
          ) : (
            <div key={each.id} className={`${look} ${styles["lozenge-split"]}`}>
              <a href="#register" className={styles["lozenge-main"]} onClick={go}>
                {freezeLozengeNames[each.id]}
              </a>
              <FreezeMarchPage page={page} name={freezeLozengeNames[each.id]} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

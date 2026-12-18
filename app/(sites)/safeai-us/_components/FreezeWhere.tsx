"use client";

import { useId } from "react";
import { freezeChoiceCopy, freezeLozengeNames } from "@/lib/content/safeai-us/march";
import { FREEZE_LOZENGES, isForAMarch, startsIn } from "@/lib/events/freeze-signups";
import styles from "../freeze.module.css";
import { useFreezeChoice } from "./FreezeChoice";

/**
 * The hero's choice of where to march, in place of a hero's buttons: the
 * form's question over the form's lozenges (FREEZE_LOZENGES), each a link
 * down to the form, which makes that choice on it as it goes
 * (FreezeChoice). A march's is filled, and one for no march outlined in
 * white.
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
        {FREEZE_LOZENGES.map((each, at) => (
          <a
            key={each.id}
            href="#register"
            className={`${styles.lozenge} ${styles["lozenge-large"]} ${isForAMarch(each) ? styles["lozenge-filled"] : styles["lozenge-light"]}`}
            onClick={() => choose({ lozenge: at, country: startsIn(each) })}
          >
            {freezeLozengeNames[each.id]}
          </a>
        ))}
      </div>
    </div>
  );
}

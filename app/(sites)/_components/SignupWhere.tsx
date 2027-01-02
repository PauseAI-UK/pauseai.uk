"use client";

import { useId } from "react";
import { marchPlaceNames, marchPlacesCopy } from "@/lib/content/march-places";
import { startingOn } from "@/lib/events/freeze-signups";
import { placesAt } from "@/lib/events/march-places";
import { m } from "./classes";
import { useFreezeChoice } from "./FreezeChoice";

/**
 * A hero's choice of where to march: a button for each place (placesAt()),
 * with its name and what pressing it does. The page's own march is filled in
 * its site's colour, and the rest are outlined, the one for no march as its site says. Each goes down to the form,
 * where its place is chosen too (FreezeChoice).
 */
export default function SignupWhere() {
  const question = useId();
  const { own, choose } = useFreezeChoice();
  return (
    <div className={m("where")} role="group" aria-labelledby={question}>
      <p id={question} className={m("where-question")}>
        {marchPlacesCopy.where}
      </p>
      <div className={m("where-places")}>
        {placesAt(own).map(({ id, march }) => (
          <a
            key={id}
            className={m(
              id === own ? "where-place where-own" : march === null ? "where-place where-none" : "where-place",
            )}
            href="#register"
            onClick={() => choose(startingOn(own, id))}
          >
            <span className={m("where-name")}>{marchPlaceNames[id]}</span>{" "}
            <span className={m("where-does")}>
              {march === null ? marchPlacesCopy.tellMe : marchPlacesCopy.register}
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}

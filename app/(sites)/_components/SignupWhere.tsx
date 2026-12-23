import { useId } from "react";
import { marchPlaceNames, marchPlacesCopy } from "@/lib/content/march-places";
import { placesAt, type MarchPlaceId } from "@/lib/events/march-places";
import type { Organisation } from "@/lib/organisations";
import { m } from "./classes";
import OutMark from "./OutMark";

/**
 * A hero's choice of where to march, on a page of `here`'s site: a button
 * for each place (placesAt()), with its name and what pressing it does. The
 * site's own march is filled in its colour, and the rest are outlined. One
 * signed up for on this page goes down to the form, telling `onChoose`
 * which it is, and one on the other site opens that site's form in a new tab.
 */
export default function SignupWhere({ here, onChoose }: { here: Organisation; onChoose?: (id: MarchPlaceId) => void }) {
  const question = useId();
  return (
    <div className={m("where")} role="group" aria-labelledby={question}>
      <p id={question} className={m("where-question")}>
        {marchPlacesCopy.where}
      </p>
      <div className={m("where-places")}>
        {placesAt(here).map(({ id, hasMarch, own, away, href }) => (
          <a
            key={id}
            className={m(own ? "where-place where-own" : "where-place")}
            href={href}
            {...(away ? { target: "_blank", rel: "noreferrer" } : { onClick: onChoose && (() => onChoose(id)) })}
          >
            <span className={m("where-name")}>{marchPlaceNames[id]}</span>{" "}
            <span className={m("where-does")}>
              <span className={m("where-action")}>{hasMarch ? marchPlacesCopy.register : marchPlacesCopy.tellMe}</span>
              {away && (
                <>
                  {" "}
                  <OutMark />
                </>
              )}
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}

import type { ReactNode } from "react";
import type { March } from "@/lib/marches";
import { m } from "./classes";

/** One of a hero's facts, such as when or where, beside its icon. */
export function HeroFact({ icon, children }: { icon: "calendar" | "map-pin"; children: ReactNode }) {
  return (
    <div className={m("hero-fact")}>
      <Icon name={icon} />
      {children}
    </div>
  );
}

/**
 * A march's when and where, as its hero gives them: the date and time, and
 * the city, with its route once that's settled. For a march that's `past`,
 * the date is labelled as when it took place. With `zone`, its times say
 * the zone they're in, for a site whose marches are in more than one.
 */
export default function HeroFacts({
  march,
  past = false,
  zone = false,
}: {
  march: March;
  past?: boolean;
  zone?: boolean;
}) {
  return (
    <div className={m("hero-facts")}>
      <HeroFact icon="calendar">
        <div>
          {past && <p className={m("hero-fact-label")}>Took place</p>}
          <p className={m("hero-fact-words")}>
            <time dateTime={march.dateIso}>{march.dateLong}</time>
            <br />
            {march.time}
            {zone && ` ${march.zone}`}
          </p>
        </div>
      </HeroFact>
      <HeroFact icon="map-pin">
        <p className={m("hero-fact-words")}>
          {march.city}
          {march.route && (
            <>
              <br />
              <span className={m("hero-route")}>
                {march.route.start.name}
                <Icon name="arrow-right" label="to" />
                {march.route.end.name}
              </span>
            </>
          )}
        </p>
      </HeroFact>
    </div>
  );
}

/** Lucide's icons, as the site's own are: thin strokes in the text's colour. */
function Icon({ name, label }: { name: keyof typeof ICONS; label?: string }) {
  return (
    <svg
      className={m(name === "arrow-right" ? "hero-route-arrow" : "hero-icon")}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {ICONS[name]}
    </svg>
  );
}

const ICONS = {
  calendar: (
    <>
      <path d="M8 2v4" />
      <path d="M16 2v4" />
      <rect width="18" height="18" x="3" y="4" rx="2" />
      <path d="M3 10h18" />
    </>
  ),
  "map-pin": (
    <>
      <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  "arrow-right": (
    <>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </>
  ),
};

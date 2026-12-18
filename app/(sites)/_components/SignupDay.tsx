import type { ReactNode } from "react";
import type { March, MarchStop } from "@/lib/marches";
import { m } from "./classes";
import Marker from "./Marker";

const mapUrl = (stop: MarchStop) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${stop.name}, ${stop.area}`)}`;

/**
 * On the day: when and the route, under the heading, or that the route is
 * still to come, and beside them what to bring and how to help, the march's
 * `involved`. The hero's See all details comes here. With `zone`, its times
 * say the zone they're in, for a site whose marches are in more than one.
 */
export default function SignupDay({
  march,
  involved,
  zone = false,
}: {
  march: March;
  involved: ReactNode;
  zone?: boolean;
}) {
  const stops = march.route
    ? [
        { kind: "From", stop: march.route.start },
        { kind: "To", stop: march.route.end },
      ]
    : [];
  return (
    <section id="on-the-day" className={m("band band-white")} aria-labelledby="day-title">
      <div className={`container ${m("split")}`}>
        <div className={m("stack")}>
          <h2 className={m("heading")} id="day-title">
            <Marker type="highlight">On the day</Marker>
          </h2>
          <div className={m("route prose")}>
            <p className={m("route-when")}>
              <time dateTime={march.dateIso}>{march.dateLong}</time>, {march.time}
              {zone && ` ${march.zone}`}
            </p>
            {stops.map(({ kind, stop }) => (
              <p key={kind}>
                <strong>{kind}</strong>{" "}
                <a className={m("text-link")} href={mapUrl(stop)} target="_blank" rel="noreferrer">
                  {stop.name}
                </a>
                , {stop.area}
              </p>
            ))}
            {!march.route && <p>We’ll announce the route nearer the day.</p>}
          </div>
        </div>

        <div className={m("stack-loose prose")}>
          <div className={m("stack-tight")}>
            <h3 className={m("subheading")}>What to bring</h3>
            <p>
              Bring a poster or sign if you can, but most of all, bring a friend or family member. We need every person
              to step up and help bring about an actual change to the law.
            </p>
          </div>
          <div className={m("stack-tight")}>
            <h3 className={m("subheading")}>Get involved</h3>
            {involved}
          </div>
        </div>
      </div>
    </section>
  );
}

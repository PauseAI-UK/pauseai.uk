import type { ReactNode } from "react";
import type { March, MarchStop } from "@/lib/content/pauseai-uk/march";
import { site } from "@/lib/content/pauseai-uk/site";
import { m } from "./classes";
import Marker from "./Marker";

const mapUrl = (stop: MarchStop) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${stop.name}, ${stop.area}`)}`;

/** How to help before the day: PauseAI UK's tabling and flyering, and its email. */
const UK_INVOLVED = (
  <p>
    We&rsquo;re looking for volunteers to help with{" "}
    <a className={m("text-link")} href={site.social.luma} target="_blank" rel="noreferrer">
      tabling and flyering
    </a>{" "}
    to advertise the protest. If you&rsquo;re interested in volunteering for several hours a week, please email{" "}
    <a className={m("text-link")} href={`mailto:${site.contactEmail}`}>
      {site.contactEmail}
    </a>
    .
  </p>
);

/**
 * On the day: when and the route, under the heading, or that the route is
 * still to come, and beside them what to bring and how to help, `involved`:
 * PauseAI UK's way unless another site's march gives its own. The hero's
 * See all details comes here.
 */
export default function SignupDay({ march, involved = UK_INVOLVED }: { march: March; involved?: ReactNode }) {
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

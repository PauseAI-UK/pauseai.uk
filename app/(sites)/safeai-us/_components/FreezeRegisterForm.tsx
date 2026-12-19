"use client";

import { useEffect, useRef, useState } from "react";
import { cardMotionProps } from "../../_components/card-motion";
import { m } from "../../_components/classes";
import SignupCards from "../../_components/SignupCards";
import SignupDone from "../../_components/SignupDone";
import { getJson, postJson } from "@/lib/ask-server";
import { freezeSignupWordsAt, type FreezeMarches } from "@/lib/content/safeai-us/march";
import { FREEZE_LOZENGES, FREEZE_SIGNUPS, type FreezeSignupId } from "@/lib/events/freeze-signups";
import type { MarchRegisterResult } from "@/lib/march-registration";
import type { CitiesOffered, ListedCountry, OfferedCity } from "@/lib/supporters/cities";
import styles from "../freeze.module.css";
import { routeBeside } from "../../_components/route-beside";
import type { FindCities } from "./FreezeCityField";
import FreezeSignupForm from "./FreezeSignupForm";

/** Where sign-up `id`'s route is from the march's page at `pathname` (routeBeside()). */
export const registerPath = (pathname: string, id: FreezeSignupId) => routeBeside(pathname, FREEZE_SIGNUPS[id].route);

/**
 * Sends the form to sign-up `id`'s route, from the page it's on, and gives
 * back its answer. Throws when there's no answer to give: offline, or the
 * server erred.
 */
export function registerForFreezeMarch(id: FreezeSignupId, input: unknown): Promise<MarchRegisterResult> {
  return postJson(registerPath(window.location.pathname, id), input);
}

/** Where the route that offers a country's cities is from the march's page at `pathname` (routeBeside()), asked for those of `country` that match `typed`. */
export const citiesPath = (pathname: string, country: string, typed: string) =>
  `${routeBeside(pathname, "cities")}?${new URLSearchParams({ country, q: typed })}`;

/**
 * Asks the site for the cities of the country with the code `country` that
 * match what's `typed`, from the page the form is on. Throws as
 * registerForFreezeMarch() does.
 */
export async function findFreezeCities(country: string, typed: string): Promise<OfferedCity[]> {
  return (await getJson<CitiesOffered>(citiesPath(window.location.pathname, country, typed))).cities;
}

/**
 * The March to Freeze AI's form (FreezeSignupForm), in the marches' register
 * band (SignupCards): it keeps each sign-up, past the spam check when
 * `turnstileSiteKey` is set, and once someone has signed up, a card says
 * so in its place, large, in the words of the sign-up they made, with the
 * address they gave, over the room the form had, as it's far shorter. Its
 * cards are light, whatever band they're in. Under each march's lozenge
 * is how many have registered for it, as `counts` has it. Its words say when each march is as `marches` has it, and
 * `countries` is every country a lozenge that asks one offers.
 * `register` sends the form, each sign-up's own route, and `findCities`
 * asks for a country's cities, the site's own route, unless a test gives
 * one.
 */
export default function FreezeRegisterForm({
  marches,
  counts,
  countries,
  turnstileSiteKey,
  register = registerForFreezeMarch,
  findCities = findFreezeCities,
}: {
  marches: FreezeMarches;
  counts: Record<FreezeSignupId, number | null>;
  countries: readonly ListedCountry[];
  turnstileSiteKey?: string;
  register?: (id: FreezeSignupId, input: unknown) => Promise<MarchRegisterResult>;
  findCities?: FindCities;
}) {
  // The sign-up last made, whose words the card after the form says.
  const [made, setMade] = useState<FreezeSignupId>(FREEZE_LOZENGES[0].places[0].signup);
  const done = freezeSignupWordsAt(marches)[made].done;
  // The page opens on the form, at once rather than scrolling down to it, unless its address points somewhere else on it.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.location.hash === "") box.current!.closest("section")!.scrollIntoView({ behavior: "instant" });
  }, []);
  return (
    <div ref={box} className={styles.light}>
      <SignupCards
        holdHeight
        form={({ onRegistered, ...card }) => (
          <FreezeSignupForm
            marches={marches}
            counts={counts}
            countries={countries}
            register={register}
            findCities={findCities}
            onRegistered={(email, id) => {
              setMade(id);
              onRegistered(email);
            }}
            turnstileSiteKey={turnstileSiteKey}
            {...card}
          />
        )}
        after={({ email, motion, onLeft }) => (
          <div className={m("share-panel")} {...cardMotionProps(motion, onLeft)}>
            <SignupDone title={done.title} large>
              {done.detail(email)}
            </SignupDone>
          </div>
        )}
      />
    </div>
  );
}

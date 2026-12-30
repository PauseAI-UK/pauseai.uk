"use client";

import { useState, type ReactNode } from "react";
import { freezeSignupWordsAt, type FreezeMarches } from "@/lib/content/freeze-signups";
import type { FreezeSignupId } from "@/lib/events/freeze-signups";
import type { MarchPlaceId } from "@/lib/events/march-places";
import type { MarchRegisterResult } from "@/lib/march-registration";
import type { ListedCountry } from "@/lib/supporters/cities";
import { cardMotionProps } from "./card-motion";
import { m } from "./classes";
import { findFreezeCities, registerForFreezeMarch } from "./freeze-routes";
import { useFreezeChoice } from "./FreezeChoice";
import type { FindCities } from "./FreezeCityField";
import FreezeSignupForm from "./FreezeSignupForm";
import SignupCards, { type AfterCard } from "./SignupCards";
import SignupDone from "./SignupDone";

/**
 * The March to Freeze AI's form (FreezeSignupForm), in the marches' register
 * band (SignupCards), the same on every march's page. Once someone has
 * signed up, a card says so in its place, large, in the words of the sign-up
 * they made, with the address they gave; or, for the page's own march,
 * `afterOwn`, a page's own card, where it has one. Under each march's
 * lozenge is how many have registered for it, as `counts` has it. Its words
 * say when each march is as `marches` has it, and `countries` is every
 * country a lozenge that asks one offers. With `turnstileSiteKey`, the
 * sign-ups that have the spam check are past it. `register` sends the form,
 * each sign-up's own route, and `findCities` asks for a country's cities,
 * the site's own route, unless a test gives one.
 */
export default function FreezeRegisterForm({
  marches,
  counts,
  countries,
  turnstileSiteKey,
  afterOwn,
  register,
  findCities,
}: {
  marches: FreezeMarches;
  counts: Record<MarchPlaceId, number | null>;
  countries: readonly ListedCountry[];
  turnstileSiteKey?: string;
  afterOwn?: (card: AfterCard) => ReactNode;
  register?: (id: FreezeSignupId, input: unknown) => Promise<MarchRegisterResult>;
  findCities?: FindCities;
}) {
  const { own } = useFreezeChoice();
  // The sign-up last made, whose words the card after the form says.
  const [made, setMade] = useState<FreezeSignupId>(own);
  const { done } = freezeSignupWordsAt(marches)[made];
  return (
    <SignupCards
      form={({ onRegistered, ...card }) => (
        <FreezeSignupForm
          marches={marches}
          counts={counts}
          countries={countries}
          register={register ?? ((id, input) => registerForFreezeMarch(own, id, input))}
          findCities={findCities ?? ((country, typed) => findFreezeCities(own, country, typed))}
          onRegistered={(email, id) => {
            setMade(id);
            onRegistered(email);
          }}
          turnstileSiteKey={turnstileSiteKey}
          {...card}
        />
      )}
      after={(card) =>
        afterOwn && made === own ? (
          afterOwn(card)
        ) : (
          <div className={m("share-panel")} {...cardMotionProps(card.motion, card.onLeft)}>
            <SignupDone title={done.title} large>
              {done.detail(card.email)}
            </SignupDone>
          </div>
        )
      }
    />
  );
}

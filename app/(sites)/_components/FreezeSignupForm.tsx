"use client";

import { Fragment, useRef, useState, type FormEvent } from "react";
import Turnstile from "@/components/ui/Turnstile";
import {
  freezeChoiceCopy,
  freezeSignupWordsAt,
  privacyPolicyOf,
  type FreezeMarches,
  type FreezeSignupWords,
} from "@/lib/content/freeze-signups";
import { marchPlaceNames, marchPlacesCopy } from "@/lib/content/march-places";
import { spamCheckCopy } from "@/lib/content/spam-check";
import {
  asksCountry,
  countriesOf,
  FREEZE_SIGNUPS,
  lozengesAt,
  phoneCountryOf,
  signupIn,
  startingOn,
  type FreezeChosen,
  type FreezeSignup,
  type FreezeSignupId,
} from "@/lib/events/freeze-signups";
import type { MarchPlaceId } from "@/lib/events/march-places";
import { asksPostcode, mustHavePostcode, type MarchInvalid, type MarchRegisterResult } from "@/lib/march-registration";
import type { ListedCountry, OfferedCity } from "@/lib/supporters/cities";
import { track } from "./analytics.client";
import { cardMotionProps, type CardMotion } from "./card-motion";
import { m } from "./classes";
import styles from "./freeze-form.module.css";
import { useFreezeChoice } from "./FreezeChoice";
import FreezeCityField, { type FindCities } from "./FreezeCityField";
import FreezeCountryField from "./FreezeCountryField";
import FreezePhoneField from "./FreezePhoneField";

type FormError = { message: string; offerLuma: boolean };

/** What to fix, a sentence for each field that's wrong, in the form's order, in the sign-up's own words. */
function toFix(
  { name, email, phone, postcode, city }: MarchInvalid["fields"],
  wrong: FreezeSignupWords["form"]["wrong"],
): string {
  return [
    name && wrong.name[name],
    email && wrong.email[email],
    phone && wrong.phone[phone],
    postcode && wrong.postcode[postcode],
    city && wrong.city[city],
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * What to say of a form that wasn't taken. A field to fix is said as is, and
 * so is the spam check's refusal; a form that didn't reach the site is the
 * sign-up's `failed`, offering Luma's own page instead where it has one.
 */
function errorFor(
  result: Exclude<MarchRegisterResult, { ok: true }> | "unreachable",
  copy: FreezeSignupWords["form"],
): FormError {
  if (result === "unreachable") return { message: copy.failed, offerLuma: true };
  if (result.reason === "invalid") return { message: toFix(result.fields, copy.wrong), offerLuma: false };
  return { message: spamCheckCopy.refused[result.reason], offerLuma: false };
}

/**
 * The March to Freeze AI's form, the register band's first card, the same on
 * the page of each city's march, in that site's colours. It asks where
 * they'll march, which is its heading, over a row of lozenges, one for each
 * place, the page's own first (lozengesAt()), of which one offered in more
 * than one country asks which, of `countries`, every country there is. The
 * choice is the page's (FreezeChoice), so one made in its hero is made here.
 * That chooses the sign-up it makes (FREEZE_SIGNUPS): what it then asks, in
 * whose words, who it says keeps the sign-up, whether it has the spam check,
 * which it's past with `turnstileSiteKey`, and where it's sent. A march's
 * sign-up says which march, and when and where, as `marches` has it, in small
 * under the lozenges; one for no march has a title there, over what it asks.
 * One that asks a city has them pick it from their country's, which
 * `findCities` asks the site for, and sent without one it says so at the
 * city's box, and sends nothing. A name and an email stay as typed from one
 * choice to the next, and so does a phone number between sign-ups that ask
 * one, with the country it's from (phoneCountryOf()) once it's typed, and the rest starts again, so a tick given to one organisation is
 * never taken as another's. `register` sends it; once it's taken,
 * `onRegistered` moves on, with the email they gave and the sign-up made.
 */
export default function FreezeSignupForm({
  marches,
  counts,
  countries,
  register,
  findCities,
  onRegistered,
  motion,
  onLeft,
  turnstileSiteKey,
}: {
  marches: FreezeMarches;
  counts: Record<MarchPlaceId, number | null>;
  countries: readonly ListedCountry[];
  register: (id: FreezeSignupId, input: unknown) => Promise<MarchRegisterResult>;
  findCities: FindCities;
  onRegistered: (email: string, id: FreezeSignupId) => void;
  motion: CardMotion;
  onLeft: () => void;
  turnstileSiteKey?: string;
}) {
  // Which lozenge is chosen, and in which country, the page's one choice, which its hero makes too.
  const { own, chosen, choose: setChosen } = useFreezeChoice();
  // The city picked, on a sign-up that asks one, and whether it was sent without one.
  const [city, setCity] = useState<OfferedCity | null>(null);
  const [cityMissing, setCityMissing] = useState(false);
  const cityBox = useRef<HTMLInputElement>(null);
  // The country the phone number is from, once it's picked or a number is typed: until then, the choice's own.
  const [phoneFrom, setPhoneFrom] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const [token, setToken] = useState("");
  // Bumped after a refusal to remount Turnstile: its tokens are single use.
  const [round, setRound] = useState(0);

  const { lozenge } = chosen;
  const id: FreezeSignupId = signupIn(lozenge, chosen.country);
  const signup: FreezeSignup = FREEZE_SIGNUPS[id];
  const words: FreezeSignupWords = freezeSignupWordsAt(marches)[id];
  const copy = words.form;
  const { asks } = signup;
  const phoneCountry = phoneFrom ?? phoneCountryOf(chosen);
  const needsPostcode = mustHavePostcode(asks);
  // The countries the lozenge is offered in, and which of them is chosen.
  const offered = countriesOf(lozenge, countries);
  const country = offered.findIndex((each) => each.code === chosen.country);

  function choose(next: FreezeChosen) {
    setChosen(next);
    pickCity(null);
    setError(null);
  }

  function pickCity(picked: OfferedCity | null) {
    setCity(picked);
    setCityMissing(false);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // A city typed and not picked is none: said at its box, with the keys put there, and nothing is sent.
    if (asks.city && !city) {
      setCityMissing(true);
      setError(null);
      cityBox.current!.focus();
      return;
    }
    const form = new FormData(e.currentTarget);
    // A field the sign-up doesn't ask isn't in the form, and is sent as blank.
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const sent = {
      name: value("name"),
      email: value("email"),
      phone: value("phone"),
      phoneCountry,
      postcode: value("postcode"),
      country: chosen.country,
      city: city && city.id,
      consent: form.get("consent") === "on",
      utmSource: new URLSearchParams(window.location.search).get("utm_source") ?? "",
      // Empty for people, filled in by bots. The server checks it.
      website: value("website"),
      turnstileToken: token,
    };

    setSubmitting(true);
    setError(null);
    let result: MarchRegisterResult | "unreachable";
    try {
      result = await register(id, sent);
    } catch {
      // The server couldn't be reached, or erred.
      result = "unreachable";
    }
    if (result === "unreachable" || !result.ok) {
      setError(errorFor(result, copy));
      setSubmitting(false);
      setToken("");
      setRound((n) => n + 1);
      return;
    }
    track({ event: "march_signup" });
    onRegistered(sent.email, id);
  }

  const consentBox = (
    <label className={m(asks.consent === "texts" ? "check check-fine" : "check")}>
      <input id="consent" name="consent" type="checkbox" />
      <span>{copy.consent}</span>
    </label>
  );

  const postcodeField = (
    <div className={m("field")}>
      <label htmlFor="postcode">
        {copy.postcode} {!needsPostcode && <span className={m("optional")}>{copy.optional}</span>}
      </label>
      <input id="postcode" name="postcode" type="text" autoComplete="postal-code" required={needsPostcode} />
      <p className={m("hint")}>{copy.postcodeHint}</p>
    </div>
  );

  return (
    <form
      className={m("signup")}
      method="post"
      onSubmit={(e) => void handleSubmit(e)}
      {...cardMotionProps(motion, onLeft)}
    >
      <fieldset className={styles.places}>
        <legend className={m("signup-head")}>{marchPlacesCopy.where}</legend>
        <div className={styles.lozenges}>
          {/* Firefox puts a radio's choice back on a reload, before the page's own choice, which starts on the
              first, is drawn; "off" keeps it from doing so, so the lozenge ticked is the form shown. */}
          {lozengesAt(own).map(({ id: place }) => {
            const count = counts[place];
            return (
              <div key={place} className={styles["lozenge-place"]}>
                <label className={styles.lozenge}>
                  <input
                    type="radio"
                    name="where"
                    autoComplete="off"
                    checked={place === lozenge.id}
                    onChange={() => choose(startingOn(own, place))}
                  />
                  {marchPlaceNames[place]}
                </label>
                {count !== null && <p className={styles["lozenge-count"]}>{marchPlacesCopy.count(count)}</p>}
              </div>
            );
          })}
        </div>
        {words.about !== null && <p className={m("hint")}>{words.about}</p>}
      </fieldset>

      {words.title !== null && <h3 className={styles["choice-title"]}>{words.title}</h3>}

      {asksCountry(lozenge) && (
        <FreezeCountryField
          label={freezeChoiceCopy.country}
          hint={freezeChoiceCopy.countryHint}
          none={freezeChoiceCopy.noCountry}
          options={offered.map((each) => each.name)}
          chosen={country}
          onChoose={(at) => choose({ lozenge, country: offered[at].code })}
        />
      )}

      <div className={m("field")}>
        <label htmlFor="name">{copy.name}</label>
        <input id="name" name="name" type="text" autoComplete="name" required data-focus-first />
      </div>

      <div className={m("field")}>
        <label htmlFor="email">{copy.email}</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
      </div>

      {asks.phone && (
        <FreezePhoneField
          label={copy.phone}
          optional={copy.optional}
          hint={copy.phoneHint}
          countries={countries}
          country={phoneCountry}
          onCountry={setPhoneFrom}
        />
      )}

      {/* What only this sign-up asks, which starts again when another is chosen, or another country. */}
      <Fragment key={`${id} ${chosen.country}`}>
        {asks.consent === "texts" && consentBox}

        {asksPostcode(asks) && postcodeField}

        {asks.city && (
          <FreezeCityField
            country={offered[country]}
            picked={city}
            onPick={pickCity}
            find={findCities}
            problem={cityMissing ? copy.wrong.city.missing : null}
            box={cityBox}
          />
        )}

        {asks.consent === "updates" && consentBox}
      </Fragment>

      {/* The honeypot: off-screen rather than display:none, which some bots
          skip; hidden from screen readers and out of the tab order, under a
          name browsers don't autofill. */}
      <div className={m("signup-hp")} aria-hidden="true">
        <label htmlFor="website">{copy.honeypot}</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div className={m("signup-error")} role="alert" hidden={!error}>
        {error && (
          <>
            <p>{error.message}</p>
            {error.offerLuma && signup.lumaUrl && (
              <p>
                <a className={m("inline-link")} href={signup.lumaUrl} target="_blank" rel="noreferrer">
                  {copy.lumaFallback}
                </a>
              </p>
            )}
          </>
        )}
      </div>

      {signup.guard === "honeypot-and-turnstile" && turnstileSiteKey && (
        <Turnstile key={round} siteKey={turnstileSiteKey} onToken={setToken} />
      )}

      <button className={m("btn signup-submit")} type="submit" disabled={submitting}>
        {submitting ? copy.submitting : copy.submit}
      </button>

      <p className={m("signup-privacy")}>
        {copy.privacy}{" "}
        <a
          className={m("inline-link")}
          href={privacyPolicyOf(signup.organisation, own)}
          target="_blank"
          rel="noreferrer"
        >
          {copy.privacyLink}
        </a>
        .
      </p>
    </form>
  );
}

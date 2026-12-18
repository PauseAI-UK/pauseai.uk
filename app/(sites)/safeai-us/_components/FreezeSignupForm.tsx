"use client";

import { Fragment, useState, type FormEvent } from "react";
import Turnstile from "@/components/ui/Turnstile";
import {
  freezeChoiceCopy,
  freezeCountryName,
  freezeLozengeNames,
  freezeSignupWords,
  type FreezeSignupWords,
} from "@/lib/content/safeai-us/march";
import { spamCheckCopy } from "@/lib/content/spam-check";
import {
  asksCountry,
  FREEZE_LOZENGES,
  FREEZE_SIGNUPS,
  type FreezeSignup,
  type FreezeSignupId,
} from "@/lib/events/freeze-signups";
import type { MarchInvalid, MarchRegisterResult } from "@/lib/march-registration";
import { track } from "../../_components/analytics.client";
import { cardMotionProps, type CardMotion } from "../../_components/card-motion";
import { m } from "../../_components/classes";
import styles from "../freeze.module.css";
import FreezeCountryField from "./FreezeCountryField";

type FormError = { message: string; offerLuma: boolean };

/** What to fix, a sentence for each field that's wrong, in the form's order, in the sign-up's own words. */
function toFix(
  { name, email, phone, postcode }: MarchInvalid["fields"],
  wrong: FreezeSignupWords["form"]["wrong"],
): string {
  return [
    name && wrong.name[name],
    email && wrong.email[email],
    phone && wrong.phone[phone],
    postcode && wrong.postcode[postcode],
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * What to say of a form that wasn't taken. A field to fix is said as is, and
 * so is the spam check's refusal; a form that didn't reach the site is the
 * sign-up's `failed`, offering its march's page on Luma instead, where it
 * has one.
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
 * The March to Freeze AI's form, the register band's first card: its own,
 * so its look can change without the marches' form's changing
 * (../../_components/SignupForm.tsx). It asks where they'll march, as a row
 * of lozenges (FREEZE_LOZENGES), starting on the first, and one offered in
 * more than one country asks which. That chooses the sign-up it makes
 * (FREEZE_SIGNUPS): what it then asks, in whose words, who it says keeps
 * the sign-up, and where it's sent. A name, an email and a phone number
 * stay as typed from one choice to the next, and the rest starts again.
 * `register` sends it; once it's taken, `onRegistered` moves on, with the
 * email they gave and the sign-up made. With `turnstileSiteKey`, it's past
 * the spam check.
 */
export default function FreezeSignupForm({
  register,
  onRegistered,
  motion,
  onLeft,
  turnstileSiteKey,
}: {
  register: (id: FreezeSignupId, input: unknown) => Promise<MarchRegisterResult>;
  onRegistered: (email: string, id: FreezeSignupId) => void;
  motion: CardMotion;
  onLeft: () => void;
  turnstileSiteKey?: string;
}) {
  // Which lozenge is chosen, and which of its countries, each by its place.
  const [chosen, setChosen] = useState({ lozenge: 0, place: 0 });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const [token, setToken] = useState("");
  // Bumped after a refusal to remount Turnstile: its tokens are single use.
  const [round, setRound] = useState(0);

  const lozenge = FREEZE_LOZENGES[chosen.lozenge];
  const id: FreezeSignupId = lozenge.places[chosen.place].signup;
  const signup: FreezeSignup = FREEZE_SIGNUPS[id];
  const words: FreezeSignupWords = freezeSignupWords[id];
  const copy = words.form;
  const { asks } = signup;
  const needsPostcode = asks.postcode === "listed";

  function choose(next: { lozenge: number; place: number }) {
    setChosen(next);
    setError(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (name: string) => String(form.get(name)).trim();
    const sent = {
      name: value("name"),
      email: value("email"),
      phone: value("phone"),
      city: asks.city ? value("city") : "",
      postcode: value("postcode"),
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
      <p className={m("signup-head")}>{copy.head}</p>

      <fieldset className={styles.places}>
        <legend>{freezeChoiceCopy.where}</legend>
        <div className={styles.lozenges}>
          {FREEZE_LOZENGES.map((each, at) => (
            <label key={each.id} className={styles.lozenge}>
              <input
                type="radio"
                name="where"
                checked={at === chosen.lozenge}
                onChange={() => choose({ lozenge: at, place: 0 })}
              />
              {freezeLozengeNames[each.id]}
            </label>
          ))}
        </div>
        <p className={m("hint")}>{words.about}</p>
      </fieldset>

      {asksCountry(lozenge) && (
        <FreezeCountryField
          label={freezeChoiceCopy.country}
          hint={`${freezeChoiceCopy.countryHint} ${freezeChoiceCopy.moreCountries}`}
          none={freezeChoiceCopy.noCountry}
          options={lozenge.places.map((place) => freezeCountryName(place.country))}
          chosen={chosen.place}
          onChoose={(place) => choose({ lozenge: chosen.lozenge, place })}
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

      <div className={m("field")}>
        <label htmlFor="phone">
          {copy.phone} <span className={m("optional")}>{copy.optional}</span>
        </label>
        <input id="phone" name="phone" type="tel" autoComplete="tel" />
        {copy.phoneHint && <p className={m("hint")}>{copy.phoneHint}</p>}
      </div>

      {/* What only this sign-up asks, which starts again when another is chosen. */}
      <Fragment key={id}>
        {asks.consent === "texts" && consentBox}

        {asks.city ? (
          <div className={m("signup-row")}>
            <div className={m("field")}>
              <label htmlFor="city">
                {copy.city} <span className={m("optional")}>{copy.optional}</span>
              </label>
              <input id="city" name="city" type="text" autoComplete="address-level2" />
              <p className={m("hint")}>{copy.cityHint}</p>
            </div>
            {postcodeField}
          </div>
        ) : (
          postcodeField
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

      {turnstileSiteKey && <Turnstile key={round} siteKey={turnstileSiteKey} onToken={setToken} />}

      <button className={m("btn signup-submit")} type="submit" disabled={submitting}>
        {submitting ? copy.submitting : copy.submit}
      </button>

      {words.privacyHref !== null && (
        <p className={m("signup-privacy")}>
          {copy.privacy}{" "}
          <a className={m("inline-link")} href={words.privacyHref} target="_blank" rel="noreferrer">
            {copy.privacyLink}
          </a>
          .
        </p>
      )}
    </form>
  );
}

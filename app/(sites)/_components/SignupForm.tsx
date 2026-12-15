"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import Turnstile from "@/components/ui/Turnstile";
import type { MarchFormCopy } from "@/lib/content/march-form";
import { spamCheckCopy } from "@/lib/content/spam-check";
import type { MarchFormAsks, MarchInvalid, MarchRegisterResult } from "@/lib/march-registration";
import { track } from "./analytics.client";
import { cardMotionProps, type CardMotion } from "./card-motion";
import { m } from "./classes";
import SignupCount from "./SignupCount";

type FormError = { message: string; offerLuma: boolean };

/** What to fix, a sentence for each field that's wrong, in the form's order, in the form's own words. */
function toFix({ name, email, phone, postcode }: MarchInvalid["fields"], wrong: MarchFormCopy["wrong"]): string {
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
 * so is the spam check's refusal; anything else is the form's `failed`,
 * offering Luma's own page instead.
 */
function errorFor(result: Exclude<MarchRegisterResult, { ok: true }> | "unreachable", copy: MarchFormCopy): FormError {
  if (result === "unreachable" || result.reason === "luma-failed") return { message: copy.failed, offerLuma: true };
  if (result.reason === "invalid") return { message: toFix(result.fields, copy.wrong), offerLuma: false };
  return { message: spamCheckCopy.refused[result.reason], offerLuma: false };
}

/**
 * The registration form, the register band's first card. `register` sends it
 * to app/api/march/register (./register.ts), which adds the person to the
 * Luma event and keeps the rest; once Luma has them, `onRegistered` moves on
 * to the share card, with the email they gave. `signups` is how many have
 * registered so far, shown in its top corner when Luma could say. Its words
 * are `copy`, and `lumaUrl` the Luma event it offers when registering fails,
 * or none for a march without one. Its privacy line links to `privacyHref`,
 * and a march with no privacy policy, `privacyHref` null, has no privacy
 * line. What it asks beyond a name, an email and a phone number is `asks`:
 * a city or none, a postal code it must have or needn't, and a tick box at
 * its foot, or under the phone number for texts alone. A form whose words
 * have no hint for the phone number shows none. With
 * `turnstileSiteKey`, it's past the spam check. It names no march itself,
 * so a site of its own can show it without the next march's facts.
 */
export default function SignupForm({
  signups,
  register,
  onRegistered,
  motion,
  onLeft,
  copy,
  lumaUrl,
  privacyHref,
  asks,
  turnstileSiteKey,
}: {
  signups: number | null;
  register: (input: unknown) => Promise<MarchRegisterResult>;
  onRegistered: (email: string) => void;
  motion: CardMotion;
  onLeft: () => void;
  copy: MarchFormCopy;
  lumaUrl: string | null;
  privacyHref: string | null;
  asks: MarchFormAsks;
  turnstileSiteKey?: string;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const [token, setToken] = useState("");
  // Bumped after a refusal to remount Turnstile: its tokens are single use.
  const [round, setRound] = useState(0);
  const needsPostcode = asks.postcode === "listed";

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (name: string) => String(form.get(name)).trim();
    const signup = {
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
      result = await register(signup);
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
    onRegistered(signup.email);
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
      <div className={m("signup-top")}>
        <p className={m("signup-head")}>{copy.head}</p>
        <SignupCount count={signups} />
      </div>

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
            {error.offerLuma && lumaUrl && (
              <p>
                <a className={m("inline-link")} href={lumaUrl} target="_blank" rel="noreferrer">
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

      {privacyHref !== null && (
        <p className={m("signup-privacy")}>
          {copy.privacy}{" "}
          <Link className={m("inline-link")} href={privacyHref}>
            {copy.privacyLink}
          </Link>
          .
        </p>
      )}
    </form>
  );
}

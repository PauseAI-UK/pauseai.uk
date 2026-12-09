"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { marchFormCopy, marchFormErrors, type MarchFormCopy } from "@/lib/content/march-form";
import type { MarchInvalid, MarchRegisterResult } from "@/lib/march-registration";
import { track } from "./analytics.client";
import { cardMotionProps, type CardMotion } from "./card-motion";
import { m } from "./classes";
import SignupCount from "./SignupCount";

type FormError = { message: string; offerLuma: boolean };

/** What's wrong with each field, in words. */
const WRONG = {
  name: { missing: marchFormErrors.missing("full name"), check: marchFormErrors.check("full name") },
  email: { missing: marchFormErrors.emailMissing, invalid: marchFormErrors.emailInvalid },
  phone: { invalid: marchFormErrors.phoneInvalid },
};

/** What to fix, a sentence for each field that's wrong, in the form's order. */
function toFix({ name, email, phone }: MarchInvalid["fields"]): string {
  return [name && WRONG.name[name], email && WRONG.email[email], phone && WRONG.phone[phone]].filter(Boolean).join(" ");
}

/** A name or email to fix is said as is; anything else, `failed`, offers Luma's own page instead. */
function errorFor(result: Exclude<MarchRegisterResult, { ok: true }> | "unreachable", failed: string): FormError {
  if (result === "unreachable" || result.reason === "luma-failed") return { message: failed, offerLuma: true };
  return { message: toFix(result.fields), offerLuma: false };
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
 * line. It names no march itself, so a site of its
 * own can show it without the next march's facts.
 */
export default function SignupForm({
  signups,
  register,
  onRegistered,
  motion,
  onLeft,
  copy = marchFormCopy,
  lumaUrl,
  privacyHref = "/privacy",
}: {
  signups: number | null;
  register: (input: unknown) => Promise<MarchRegisterResult>;
  onRegistered: (email: string) => void;
  motion: CardMotion;
  onLeft: () => void;
  copy?: MarchFormCopy;
  lumaUrl: string;
  privacyHref?: string | null;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FormError | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (name: string) => String(form.get(name)).trim();
    const signup = {
      name: value("name"),
      email: value("email"),
      phone: value("phone"),
      city: value("city"),
      postcode: value("postcode"),
      consent: form.get("consent") === "on",
      utmSource: new URLSearchParams(window.location.search).get("utm_source") ?? "",
      // Empty for people, filled in by bots. The server checks it.
      website: value("website"),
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
      setError(errorFor(result, copy.failed));
      setSubmitting(false);
      return;
    }
    track({ event: "march_signup" });
    onRegistered(signup.email);
  }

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
        <p className={m("hint")}>{copy.phoneHint}</p>
      </div>

      <div className={m("signup-row")}>
        <div className={m("field")}>
          <label htmlFor="city">
            {copy.city} <span className={m("optional")}>{copy.optional}</span>
          </label>
          <input id="city" name="city" type="text" autoComplete="address-level2" />
          <p className={m("hint")}>{copy.cityHint}</p>
        </div>
        <div className={m("field")}>
          <label htmlFor="postcode">
            {copy.postcode} <span className={m("optional")}>{copy.optional}</span>
          </label>
          <input id="postcode" name="postcode" type="text" autoComplete="postal-code" />
          <p className={m("hint")}>{copy.postcodeHint}</p>
        </div>
      </div>

      <label className={m("check")}>
        <input id="consent" name="consent" type="checkbox" />
        <span>{copy.consent}</span>
      </label>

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

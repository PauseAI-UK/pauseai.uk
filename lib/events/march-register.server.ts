import "server-only";
import { checkMarchRegistration, type MarchRegisterResult, type MarchRegistration } from "@/lib/march-registration";
import { MARCHES, type March, type MarchSignup, type SigningUpMarchId } from "@/lib/marches";
import { serverProblems } from "@/lib/server/copy";
import { query } from "@/lib/server/db.server";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { FORMS } from "@/lib/supporters/forms";
import { inPostalCodeList } from "@/lib/supporters/postal-codes.server";
import type { SignupForm } from "./signup-form.server";

// Each march's sign-up form, as a spec of a public form that signs someone
// up for Luma events (answerSignupForm), from its entry in MARCHES, and
// whether someone is signed up for the march PauseCon's form asks about.

/** The form's hidden field, which bots fill in. */
const HONEYPOT_FIELD = "website";

/** March `id`'s sign-up form, as its entry in MARCHES says. */
export function marchSignupForm(id: SigningUpMarchId): SignupForm<MarchRegistration, MarchRegisterResult> {
  const march: March = MARCHES[id];
  const signup: MarchSignup = MARCHES[id].signup;
  return {
    form: march.form,
    called: "march",
    guard: { kind: signup.guard, field: HONEYPOT_FIELD, pretend: { ok: true } },
    async check(raw, country) {
      const check = checkMarchRegistration(raw, signup.asks, country);
      if (!check.ok) return { ok: false, answer: check };
      const { registration } = check;
      if (signup.asks.postcode === "listed" && !(await inPostalCodeList(registration.postcode!)))
        return { ok: false, answer: { ok: false, reason: "invalid", fields: { postcode: "unknown" } } };
      return { ok: true, kept: registration };
    },
    onceEach: null,
    lumaEvents: () => [march.lumaEventId],
    guest: ({ name, email, postcode }) => ({ name, email, postcode }),
    lumaNotConfigured: serverProblems.lumaNotConfigured(),
    keep: (registration, luma, db) => addFormEntry(march.form, registration, luma, db),
    // Luma has them, and has emailed them, so its answer stands.
    ifNotKept: serverProblems.signUpNotKept(),
    bulkNotice: signup.bulkNotice && FORMS[signup.bulkNotice].where,
    async answer(_, [{ status }]) {
      switch (signup.ifLumaFailed) {
        case "tell":
          // "skipped" is the person's own doing, or an admin's, on Luma's calendar, so not an error: Luma's own
          // page, which the form offers, still takes most of them.
          return status === "added" ? { ok: true } : { ok: false, reason: "luma-failed" };
        case "say-registered":
          return { ok: true };
      }
    },
  };
}

/** The march PauseCon's form asks whether they're coming to, PauseAI UK's next. */
const PAUSECON_MARCH = "uk-2027-04" satisfies SigningUpMarchId;

/** That march's sign-up form, for PauseCon's to sign someone up for it too (takeSignup). */
export const pauseConMarchSignup = marchSignupForm(PAUSECON_MARCH);

/**
 * Whether `email` is signed up for the march PauseCon's form asks about already: a guest of its Luma
 * event, as the import last copied them, or one a form added since.
 */
export async function onMarch(email: string): Promise<boolean> {
  const rows = await query(
    `SELECT 1 FROM luma_guests g JOIN luma_people p USING (user_id)
     WHERE g.event_id = $1 AND g.removed_at IS NULL AND g.approval_status <> 'declined' AND p.email = lower(trim($2))
     UNION ALL
     SELECT 1 FROM form_entry_luma l JOIN form_entries f ON f.id = l.entry_id
     WHERE l.event_id = $1 AND l.status = 'added' AND f.email_lower = lower(trim($2))
     LIMIT 1`,
    [MARCHES[PAUSECON_MARCH].lumaEventId, email],
  );
  return rows.length > 0;
}

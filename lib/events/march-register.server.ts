import "server-only";
import { TREATY_MARCH_FORM, treatyFormAsks } from "@/lib/content/ai-treaty-now/march";
import { marchFormAsks } from "@/lib/content/march-form";
import {
  checkMarchRegistration,
  type MarchFormAsks,
  type MarchRegisterResult,
  type MarchRegistration,
} from "@/lib/march-registration";
import { serverProblems } from "@/lib/server/copy";
import { query } from "@/lib/server/db.server";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { FORMS, type EmailBoxForm, type FormName } from "@/lib/supporters/forms";
import { inPostalCodeList } from "@/lib/supporters/postal-codes.server";
import { MARCH_EVENT_ID, MARCH_FORM, TREATY_MARCH_EVENT_ID } from "./march.server";
import type { SignupForm } from "./signup-form.server";

// Each march's sign-up form, as a spec of a public form that signs someone
// up for Luma events (answerSignupForm), and whether someone is signed up
// for the march.

/** What one march's sign-up form does that another's doesn't. */
type MarchSignup = {
  form: FormName;
  /** Its Luma event, which every deploy registers people for. */
  event: string;
  asks: MarchFormAsks;
  /** A hidden field alone, or with Turnstile too. */
  guard: "honeypot" | "honeypot-and-turnstile";
  /**
   * What they're told when Luma didn't take them: "tell", that it failed,
   * so the form offers Luma's own page; or "say-registered", as if it
   * worked, while the Luma import tries again for a few days
   * (RETRY_REGISTERING_FOR).
   */
  ifLumaFailed: "tell" | "say-registered";
  /** Its form, if its box is a yes to email, for the email to someone who has stopped our bulk email. */
  bulkNotice: EmailBoxForm | null;
};

/** The form's hidden field, which bots fill in. */
const HONEYPOT_FIELD = "website";

/** A march's sign-up form, from what it does that another's doesn't. */
function marchSignupForm(march: MarchSignup): SignupForm<MarchRegistration, MarchRegisterResult> {
  return {
    form: march.form,
    called: "march",
    guard: { kind: march.guard, field: HONEYPOT_FIELD, pretend: { ok: true } },
    async check(raw, country) {
      const check = checkMarchRegistration(raw, march.asks, country);
      if (!check.ok) return { ok: false, answer: check };
      const { registration } = check;
      if (march.asks.postcode === "listed" && !(await inPostalCodeList(registration.postcode!)))
        return { ok: false, answer: { ok: false, reason: "invalid", fields: { postcode: "unknown" } } };
      return { ok: true, kept: registration };
    },
    onceEach: null,
    lumaEvents: () => [march.event],
    guest: ({ name, email, postcode }) => ({ name, email, postcode }),
    lumaNotConfigured: serverProblems.lumaNotConfigured(),
    keep: (registration, luma, db) => addFormEntry(march.form, registration, luma, db),
    // Luma has them, and has emailed them, so its answer stands.
    ifNotKept: serverProblems.signUpNotKept(),
    bulkNotice: march.bulkNotice && FORMS[march.bulkNotice].where,
    async answer(_, [{ status }]) {
      switch (march.ifLumaFailed) {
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

/**
 * PauseAI UK's march's sign-up (app/api/march/register): past a hidden
 * field, it tells someone Luma didn't take that it failed.
 */
export const ukMarchSignup = marchSignupForm({
  form: MARCH_FORM,
  event: MARCH_EVENT_ID,
  asks: marchFormAsks,
  guard: "honeypot",
  ifLumaFailed: "tell",
  bulkNotice: MARCH_FORM,
});

/**
 * The March for an AI Treaty's sign-up (app/(sites)/ai-treaty-now/register):
 * past a hidden field and Turnstile, it tells them they're registered
 * whatever Luma said, and its box is a yes to texts alone.
 */
export const treatyMarchSignup = marchSignupForm({
  form: TREATY_MARCH_FORM,
  event: TREATY_MARCH_EVENT_ID,
  asks: treatyFormAsks,
  guard: "honeypot-and-turnstile",
  ifLumaFailed: "say-registered",
  bulkNotice: null,
});

/**
 * Whether `email` is signed up for the march already: a guest of its Luma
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
    [MARCH_EVENT_ID, email],
  );
  return rows.length > 0;
}

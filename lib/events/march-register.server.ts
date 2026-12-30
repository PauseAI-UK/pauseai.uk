import "server-only";
import {
  asksOfMarch,
  checkMarchRegistration,
  mustBeListed,
  type MarchRegisterResult,
  type MarchRegistration,
} from "@/lib/march-registration";
import { MARCHES, type March, type MarchSignup, type SigningUpMarchId } from "@/lib/marches";
import { serverProblems } from "@/lib/server/copy";
import type { ListedCity } from "@/lib/supporters/cities";
import { cityById } from "@/lib/supporters/cities.server";
import { query } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { problem } from "@/lib/server/problems.server";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { FORMS } from "@/lib/supporters/forms";
import { inPostalCodeList } from "@/lib/supporters/postal-codes.server";
import { FREEZE_SIGNUPS, freezeSignupNamed, type FreezeSignup } from "./freeze-signups";
import { answerSignupForm, type SignupForm } from "./signup-form.server";

// Each march's sign-up form, as a spec of a public form that signs someone
// up for Luma events (answerSignupForm), from its entry in MARCHES; each
// sign-up the March to Freeze AI's form makes, the same way, from its entry
// in FREEZE_SIGNUPS; and whether someone is signed up for the march
// PauseCon's form asks about.

/** The form's hidden field, which bots fill in. */
const HONEYPOT_FIELD = "website";

/** What a sign-up says of itself, a march's own or one for no march: the form it's kept as, what it asks, its guard, and the Luma event it registers for, if any. */
type Signup = Pick<FreezeSignup, "form" | "lumaEventId" | "asks" | "guard" | "bulkNotice">;

/** A sign-up as it's kept, once checked: with the city they picked as the list of the world's cities has it, or none. */
export type MarchSignupKept = Omit<MarchRegistration, "city"> & { city: ListedCity | null };

/** The spec of a form that takes `signup`. */
function signupForm(signup: Signup): SignupForm<MarchSignupKept, MarchRegisterResult> {
  return {
    form: signup.form,
    called: "march",
    guard: { kind: signup.guard, field: HONEYPOT_FIELD, pretend: { ok: true } },
    async check(raw, country) {
      const check = checkMarchRegistration(raw, signup.asks, country);
      if (!check.ok) return { ok: false, answer: check };
      const { registration } = check;
      if (mustBeListed(signup.asks) && !(await inPostalCodeList(registration.postcode!)))
        return { ok: false, answer: { ok: false, reason: "invalid", fields: { postcode: "unknown" } } };
      // The city picked has to be one of the list's, in the country they said: an id alone could be any city's.
      const city = registration.city && cityById(registration.city.id);
      if (registration.city && city?.country !== registration.city.country)
        return { ok: false, answer: { ok: false, reason: "invalid", fields: { city: "unknown" } } };
      return { ok: true, kept: { ...registration, city } };
    },
    onceEach: null,
    lumaEvents: () => (signup.lumaEventId === null ? [] : [signup.lumaEventId]),
    guest: ({ name, email, postcode }) => ({ name, email, postcode }),
    lumaNotConfigured: serverProblems.lumaNotConfigured(),
    // A city picked is kept by its name, as a town anyone gives is, and by its id, with where it is.
    keep: ({ city, ...registration }, luma, db) =>
      addFormEntry(signup.form, { ...registration, city: city?.name ?? null, picked: city }, luma, db),
    // Luma has them, and has emailed them, so its answer stands.
    ifNotKept: serverProblems.signUpNotKept(),
    bulkNotice: signup.bulkNotice && FORMS[signup.bulkNotice].where,
    // Kept, whatever Luma said, so the Luma import registers them later if Luma didn't now.
    answer: async () => ({ ok: true }),
  };
}

/** March `id`'s sign-up form, as its entry in MARCHES says. */
export function marchSignupForm(id: SigningUpMarchId): SignupForm<MarchSignupKept, MarchRegisterResult> {
  const march: March = MARCHES[id];
  const signup: MarchSignup = MARCHES[id].signup;
  return signupForm({ form: march.form, lumaEventId: march.lumaEventId, ...signup, asks: asksOfMarch(signup.asks) });
}

/**
 * Answers what the March to Freeze AI's form sent as the sign-up named
 * `name`, as its entry in FREEZE_SIGNUPS says, for the organisation whose
 * sign-up it is, whichever site's address it was sent to; undefined where
 * that's no sign-up's name. `body` is what it sent, read as JSON: undefined
 * for one that wasn't JSON, which is reported, and answered as an empty form.
 */
export async function answerFreezeSignup(name: string, body: unknown): Promise<MarchRegisterResult | undefined> {
  const id = freezeSignupNamed(name);
  if (id === undefined) return undefined;
  const signup: FreezeSignup = FREEZE_SIGNUPS[id];
  return inOrganisation(signup.organisation, async () => {
    if (body === undefined) problem(serverProblems.badBody({ from: "The march form" }));
    return answerSignupForm(signupForm(signup), body);
  });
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

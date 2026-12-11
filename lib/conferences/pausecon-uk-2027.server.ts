import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import {
  checkPauseConSignup,
  PAUSECON_DAYS,
  PAUSECON_FORM,
  PAUSECON_SLUG,
  pauseConBedsOpen,
  pauseConEvents,
  type PauseConDay,
  type PauseConSignupResult,
} from "./pausecon-uk-2027";
import { onMarch, registerForMarch } from "@/lib/events/march-register.server";
import { now } from "@/lib/now";
import { conferenceForSignup, signUp } from "./signups.server";
import type { NewSignup, SignupConference, SignupEvent } from "./signups";

// PauseCon UK 2027's sign-up form on the server: whether it's open, and
// signing someone up from what it sent.

/** The conference and each day's event, once staff have made it with its five events; undefined before. */
async function pauseCon(): Promise<
  { conference: SignupConference; events: Record<PauseConDay, SignupEvent> } | undefined
> {
  const conference = await conferenceForSignup(PAUSECON_SLUG);
  const events = conference && pauseConEvents(conference.events);
  return events && { conference, events };
}

/** Whether the form can take sign-ups: staff have set the conference up. */
export async function pauseConIsOpen(): Promise<boolean> {
  return (await pauseCon()) !== undefined;
}

/**
 * Signs someone up from what the form sent, once it's checked: registers
 * them on Luma for the days they ticked and keeps the sign-up (signUp),
 * then, if they said Yes to the march and aren't signed up for it already,
 * signs them up for it as its own form would (registerForMarch). Answers
 * each day with what became of it and its page on Luma, and whether they're
 * on the march now, for the form to say.
 */
export async function signUpForPauseCon(input: unknown, request?: Request): Promise<PauseConSignupResult> {
  const open = await pauseCon();
  if (!open) return { ok: false, reason: "not-open" };
  const { country } = await currentOrganisation();
  const check = checkPauseConSignup(input, open.events, pauseConBedsOpen(now()), country);
  if (!check.ok) return check;
  const result = await signUp(open.conference, PAUSECON_FORM, check.signup, request);
  if (!result.ok) return result;
  const march = check.march && ((await onMarch(check.signup.email)) || (await toMarch(check.signup, request)));
  const days = PAUSECON_DAYS.flatMap((day) => {
    const { id, url } = open.events[day];
    const said = result.days.find(({ event }) => event === id);
    return said ? [{ day, status: said.status, url }] : [];
  });
  return { ok: true, days, bed: check.signup.bed, waiting: result.waiting, march };
}

/** Signs someone up for the march from their PauseCon sign-up; whether Luma took them. */
async function toMarch(signup: NewSignup, request?: Request): Promise<boolean> {
  const { name, email, phone, postcode, consent, utmSource } = signup;
  return (
    (await registerForMarch({ name, email, phone, city: null, postcode, consent, utmSource }, request)) === "added"
  );
}

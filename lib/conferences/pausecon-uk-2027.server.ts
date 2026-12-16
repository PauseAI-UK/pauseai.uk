import "server-only";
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
import { onMarch, pauseConMarchSignup } from "@/lib/events/march-register.server";
import { takeSignup, type SignupForm } from "@/lib/events/signup-form.server";
import { now } from "@/lib/now";
import { query } from "@/lib/server/db.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { conferenceForSignup, conferenceTaking, type ConferenceKept } from "./signups.server";
import type { SignupConference, SignupEvent } from "./signups";

// PauseCon UK 2027's sign-up form on the server: whether it's open, and
// its spec as a public form that signs someone up for Luma events
// (answerSignupForm).

/** The conference and each day's event, once staff have made it with an event for each day; undefined before. */
async function pauseCon(): Promise<
  { conference: SignupConference; events: Record<PauseConDay, SignupEvent> } | undefined
> {
  const conference = await conferenceForSignup(PAUSECON_SLUG);
  const events = conference && pauseConEvents(conference.events, await currentOrganisation());
  return events && { conference, events };
}

/** Whether the form can take sign-ups: staff have set the conference up. */
export async function pauseConIsOpen(): Promise<boolean> {
  return (await pauseCon()) !== undefined;
}

/** A PauseCon sign-up its check has passed: each day's event, and whether they said Yes to the march. */
type PauseConKept = ConferenceKept & { events: Record<PauseConDay, SignupEvent>; march: boolean };

const taking = conferenceTaking<PauseConKept>(PAUSECON_FORM);

/**
 * PauseCon UK 2027's sign-up form (app/api/pausecon-uk-2027/sign-up), past
 * Turnstile: it signs someone up as every conference's form does
 * (conferenceTaking), then, if they said Yes to the march and aren't
 * signed up for it already, signs them up for it as its own form would
 * (pauseConMarchSignup). It answers each day with what became of it and
 * its page on Luma, and whether they're on the march now, for the form to
 * say.
 */
export const pauseConSignup: SignupForm<PauseConKept, PauseConSignupResult> = {
  ...taking,
  guard: { kind: "turnstile" },
  async check(raw, country) {
    const open = await pauseCon();
    if (!open) return { ok: false, answer: { ok: false, reason: "not-open" } };
    const check = checkPauseConSignup(raw, open.events, pauseConBedsOpen(now()), country);
    if (!check.ok) return { ok: false, answer: check };
    return { ok: true, kept: { ...open, signup: check.signup, march: check.march } };
  },
  async answer(kept, luma, request) {
    const { signup, events } = kept;
    const result = await taking.answer(kept, luma);
    const march = kept.march && ((await onMarch(signup.email)) || (await toMarch(kept, request)));
    const days = PAUSECON_DAYS.flatMap((day) => {
      const { id, url } = events[day];
      const said = result.days.find(({ event }) => event === id);
      return said ? [{ day, status: said.status, url }] : [];
    });
    return { ok: true, days, bed: signup.bed, waiting: result.waiting, march };
  },
};

/** Signs someone up for the march from their PauseCon sign-up; whether Luma took them. */
async function toMarch({ signup }: PauseConKept, request?: Request): Promise<boolean> {
  const { name, email, phone, postcode, consent, utmSource } = signup;
  const registration = { name, email, phone, city: null, postcode, consent, utmSource };
  return (await takeSignup(pauseConMarchSignup, registration, request)).ok;
}

/**
 * How many are coming to the lobby, by their postcode's constituency, as
 * the lookup of supporters' places stored it (lib/supporters/places.server.ts),
 * and in all: its guests on Luma who signed up and weren't turned away or
 * removed. None before staff have set the conference up.
 */
export async function lobbyingByConstituency(): Promise<{ byConstituency: Map<string, number>; total: number }> {
  const open = await pauseCon();
  if (!open) return { byConstituency: new Map(), total: 0 };
  const rows = await query<{ constituency: string | null; n: number }>(
    `SELECT pp.constituency, count(*)::int AS n FROM luma_guests g
       LEFT JOIN postcode_places pp ON pp.postcode = upper(replace(g.postcode, ' ', ''))
     WHERE g.event_id = $1 AND g.removed_at IS NULL AND g.approval_status IN ('approved', 'pending_approval')
     GROUP BY pp.constituency`,
    [open.events.lobby.id],
  );
  return {
    byConstituency: new Map(rows.flatMap(({ constituency, n }) => (constituency ? [[constituency, n] as const] : []))),
    total: rows.reduce((sum, row) => sum + row.n, 0),
  };
}

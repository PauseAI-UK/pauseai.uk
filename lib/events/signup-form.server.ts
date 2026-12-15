import "server-only";
import type { SpamReason } from "@/lib/content/spam-check";
import type { Country } from "@/lib/organisations";
import type { Reported } from "@/lib/problems";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { addLumaGuest, type NewGuest } from "@/lib/server/outside-services/luma-guests.server";
import { checkNotSpam } from "@/lib/server/outside-services/turnstile.server";
import { note, problem } from "@/lib/server/problems.server";
import { sendBulkNotice } from "@/lib/supporters/email-settings.server";
import type { EntryLuma } from "@/lib/supporters/form-entries.server";
import type { FormName } from "@/lib/supporters/forms";

// The public forms that sign someone up for Luma events: each march's and
// each conference's. Each form is a spec (SignupForm) that says every part
// of it, and answerSignupForm() owns the order of the steps, so no form
// decides its own: the spam check, the form's check, whether they've sent
// it before, Luma, keeping it, the email about "No bulk emails", and the
// answer.

/**
 * How a form tells a bot from a person: a hidden field that bots fill in,
 * Cloudflare's Turnstile (checkNotSpam), or both. A bot that fills in the
 * hidden field is told `pretend`, as if it worked, so it has no reason to
 * try again differently.
 */
export type SignupGuard<Answer> =
  | { kind: "honeypot"; field: string; pretend: Answer }
  | { kind: "honeypot-and-turnstile"; field: string; pretend: Answer }
  | { kind: "turnstile" };

/** What a form's check came to: what to keep, or the answer that refuses it. */
export type SignupChecked<Kept, Answer> = { ok: true; kept: Kept } | { ok: false; answer: Answer };

/**
 * What a public form that signs someone up for Luma events does once it
 * has checked what was sent, every part said, with `null` or a named
 * choice where it has nothing to say. `Kept` is a sign-up its check has
 * passed, and `Answer` what the form is told.
 */
export type SignupTaking<Kept, Answer> = {
  /** Its sign-ups' form (form_entries.form). */
  form: FormName;
  /** What its notes in the logs start with, in brackets. */
  called: string;
  /**
   * For a form each person sends once: whether they have, by their email,
   * in `db` or else on their own, and what they're told if so. Asked before
   * Luma, and again as the sign-up is kept, so of two sends at the same
   * moment only one is kept. Null for a form that can be sent again.
   */
  onceEach: {
    sentBefore(kept: Kept, db?: Queryable): Promise<boolean>;
    email(kept: Kept): string;
    answer: Answer;
  } | null;
  /** The Luma events it registers them for, and what Luma is given of them. */
  lumaEvents(kept: Kept): readonly string[];
  guest(kept: Kept): NewGuest;
  /** The problem reported when the organisation has no Luma key, so nothing could be registered. */
  lumaNotConfigured: Reported;
  /** Keeps the sign-up, with what Luma said of each event, in `db`; the form entry's ID. */
  keep(kept: Kept, luma: EntryLuma[], db: Queryable): Promise<number>;
  /**
   * What happens when keeping it fails, after Luma has registered them and
   * emailed them: reported as this problem, and the answer given as if it
   * were kept; or "error", thrown, so they get the error page and can send
   * it again.
   */
  ifNotKept: Reported | "error";
  /**
   * Where they ticked its box, in the email to someone who has stopped our
   * bulk email (sendBulkNotice); null for a form whose box isn't a yes to
   * email.
   */
  bulkNotice: string | null;
  /** What they're told once it's done, from what Luma said of each event; where what Luma failed says is decided. */
  answer(kept: Kept, luma: EntryLuma[], request?: Request): Promise<Answer>;
};

/** A public form that signs someone up for Luma events: how it's guarded against spam, how what it sent is checked, and what it does then. */
export type SignupForm<Kept, Answer> = SignupTaking<Kept, Answer> & {
  guard: SignupGuard<Answer>;
  /** What it sent, read by `country`'s rules, the organisation's. */
  check(raw: Record<string, unknown>, country: Country): Promise<SignupChecked<Kept, Answer>>;
};

/** A field as typed, trimmed: blank for one that isn't text. */
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** The refusal of a spam check that refuses, if it does. */
const refusal = (spam: { drop: boolean; reason?: SpamReason }) => spam.reason;

/** What the spam check came to: pretend it worked, refuse, or go on (undefined). */
async function spamCheck<Answer>(
  guard: SignupGuard<Answer>,
  raw: Record<string, unknown>,
): Promise<{ pretend: Answer } | { refused: SpamReason } | undefined> {
  const turnstileToken = typeof raw.turnstileToken === "string" ? raw.turnstileToken : undefined;
  let reason: SpamReason | undefined;
  switch (guard.kind) {
    case "honeypot":
      if (text(raw[guard.field])) return { pretend: guard.pretend };
      return undefined;
    case "honeypot-and-turnstile": {
      const spam = await checkNotSpam({ nickname: text(raw[guard.field]), turnstileToken });
      if (spam.drop) return { pretend: guard.pretend };
      reason = refusal(spam);
      break;
    }
    case "turnstile":
      reason = refusal(await checkNotSpam({ turnstileToken }));
      break;
  }
  return reason && { refused: reason };
}

/**
 * Answers what a form sent, `input`, as its spec says, in this order:
 *
 * 1. the spam check (SignupGuard);
 * 2. the form's own check;
 * 3. for a form each person sends once, whether they have;
 * 4. registering them on Luma for its events, at once. Luma emails them
 *    its confirmation for each, or, for an event that needs approval,
 *    that their request is waiting;
 * 5. keeping the sign-up, whatever Luma said, with what it said for each
 *    event, and what the spec says if that fails;
 * 6. emailing them a way to lift "No bulk emails", if it stops what the
 *    box they ticked asked for (sendBulkNotice);
 * 7. the form's answer.
 */
export async function answerSignupForm<Kept, Answer>(
  spec: SignupForm<Kept, Answer>,
  input: unknown,
  request?: Request,
): Promise<Answer | { ok: false; reason: SpamReason }> {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const spam = await spamCheck(spec.guard, raw);
  if (spam && "pretend" in spam) {
    note(`[${spec.called}] Honeypot filled in; ignoring the sign-up.`);
    return spam.pretend;
  }
  if (spam) return { ok: false, reason: spam.refused };

  const checked = await spec.check(raw, (await currentOrganisation()).country);
  if (!checked.ok) return checked.answer;
  return takeSignup(spec, checked.kept, request);
}

/**
 * Steps 3 to 7 of answerSignupForm, for a sign-up already checked: for
 * another form that signs someone up for this one's events too, as
 * PauseCon's does for the march.
 */
export async function takeSignup<Kept, Answer>(
  spec: SignupTaking<Kept, Answer>,
  kept: Kept,
  request?: Request,
): Promise<Answer> {
  const { onceEach } = spec;
  if (onceEach && (await onceEach.sentBefore(kept))) return onceEach.answer;

  const guest = spec.guest(kept);
  const luma = await Promise.all(
    spec.lumaEvents(kept).map(async (eventId) => ({ eventId, status: (await addLumaGuest(eventId, guest)).status })),
  );
  if (luma.some((event) => event.status === "not-configured")) problem(spec.lumaNotConfigured);

  const stored = await keepSignup(spec, kept, luma);
  if (stored && "already" in stored) return stored.already;
  if (stored) {
    note(`[${spec.called}] Kept sign-up ${stored.entry}: Luma ${luma.map((event) => event.status).join(", ")}.`);
    if (spec.bulkNotice !== null) await sendBulkNotice(stored.entry, spec.bulkNotice, request);
  }
  return spec.answer(kept, luma, request);
}

/**
 * Keeps a sign-up (step 5): its form entry's ID; for a form each person
 * sends once, the answer that says so when another send was kept first;
 * undefined when it couldn't be kept, which is reported, for a form that
 * goes on.
 */
async function keepSignup<Kept, Answer>(
  spec: SignupTaking<Kept, Answer>,
  kept: Kept,
  luma: EntryLuma[],
): Promise<{ entry: number } | { already: Answer } | undefined> {
  try {
    return await transaction(async (db) => {
      const { onceEach } = spec;
      if (onceEach) {
        // Held until the transaction ends, so a second send of the same form waits here, then finds the first.
        await query(
          "SELECT pg_advisory_xact_lock(hashtext($1), hashtext(lower(trim($2))))",
          [spec.form, onceEach.email(kept)],
          db,
        );
        if (await onceEach.sentBefore(kept, db)) return { already: onceEach.answer };
      }
      return { entry: await spec.keep(kept, luma, db) };
    });
  } catch (error) {
    if (spec.ifNotKept === "error") throw error;
    problem(spec.ifNotKept, error);
    return undefined;
  }
}

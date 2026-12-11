// The March for an AI Treaty's sign-up's endpoint (TreatyRegisterForm posts
// to it): past the spam check, it checks the form, adds the person to the
// march's Luma event, which emails them its confirmation, and keeps the
// sign-up as one of AI Treaty Now's form entries, which the supporters' code
// makes a supporter of, with what Luma said. Whatever Luma said, they're
// told they're registered: one Luma failed, or that couldn't be sent as AI
// Treaty Now has no Luma key yet, the Luma import registers later
// (lib/events/luma-import.server.ts). A route
// rather than a Server Action: an action's ID changes with every build, so a
// page opened before a deploy couldn't register after it, where this
// address stays put. In AI Treaty Now's folder, so an address that serves
// every organisation's pages, such as a deploy preview's, knows the
// sign-up is AI Treaty Now's (organisationFor(), lib/site-hosts.ts).
import { NextResponse } from "next/server";
import { TREATY_MARCH_FORM, treatyFormAsks } from "@/lib/content/ai-treaty-now/march";
import { checkMarchRegistration, type MarchRegisterResult } from "@/lib/march-registration";
import type { Country } from "@/lib/organisations";
import { serverProblems } from "@/lib/server/copy";
import { readJsonIfAny } from "@/lib/server/json.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { checkNotSpam } from "@/lib/server/outside-services/turnstile.server";
import { note, problem } from "@/lib/server/problems.server";
import { organisationFor, requestHost, TREATY_FILES } from "@/lib/site-hosts";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { addLumaGuest } from "@/lib/server/outside-services/luma-guests.server";
import { TREATY_MARCH_EVENT_ID } from "@/lib/events/march.server";
import { inPostalCodeList } from "@/lib/supporters/postal-codes.server";

/** The form's honeypot field: hidden from people, filled in by bots that fill in everything. */
const HONEYPOT_FIELD = "website";

/** Answers with a MarchRegisterResult, always 200. The logs leave out the email address. */
export async function POST(request: Request) {
  const body = await readJsonIfAny(request);
  const organisation = organisationFor(requestHost(request.headers), TREATY_FILES);
  const result = await inOrganisation(organisation, async () => {
    if (body === undefined) problem(serverProblems.badBody({ from: "The march form" }));
    return register(body ?? null, organisation.country);
  });
  return NextResponse.json(result);
}

async function register(input: unknown, country: Country): Promise<MarchRegisterResult> {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;

  // A bot is told it worked, so it has no reason to try again differently.
  const honeypot = raw[HONEYPOT_FIELD];
  const token = raw.turnstileToken;
  const spam = await checkNotSpam({
    nickname: typeof honeypot === "string" ? honeypot.trim() : undefined,
    turnstileToken: typeof token === "string" ? token : undefined,
  });
  if (spam.drop) {
    note("[march] Honeypot filled in; ignoring the sign-up.");
    return { ok: true };
  }
  if (spam.reason) return { ok: false, reason: spam.reason };

  const check = checkMarchRegistration(raw, treatyFormAsks, country);
  if (!check.ok) return check;
  const { registration } = check;
  if (!(await inPostalCodeList(registration.postcode!))) {
    return { ok: false, reason: "invalid", fields: { postcode: "unknown" } };
  }

  const event = TREATY_MARCH_EVENT_ID;
  const luma = await addLumaGuest(event, {
    name: registration.name,
    email: registration.email,
    postcode: registration.postcode,
  });
  const id = await addFormEntry(TREATY_MARCH_FORM, registration, [{ eventId: event, status: luma.status }]);
  note(`[march] Kept sign-up ${id}: Luma ${luma.status}.`);
  if (luma.status === "not-configured") problem(serverProblems.lumaNotConfigured());
  return { ok: true };
}

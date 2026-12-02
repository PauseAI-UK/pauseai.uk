// The march sign-up's endpoint (SignupForm posts to it): checks the form,
// adds the person to the march's Luma event, which emails them its
// confirmation, and keeps what they gave as a form entry, whatever Luma said,
// emailing them a way to lift "No bulk emails" if it stops what they asked for
// (sendBulkNotice). A route rather than a Server Action: an action's ID
// changes with every build, so a page opened before a deploy couldn't
// register after it, where this address stays put.
import { NextResponse } from "next/server";
import { checkMarchRegistration, type MarchRegisterResult } from "@/lib/march-registration";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { sendBulkNotice } from "@/lib/supporters/email-settings.server";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { MARCH_FORM, marchEventId } from "@/lib/events/march.server";
import { addLumaGuest } from "@/lib/server/outside-services/luma-guests.server";
import { note, problem } from "@/lib/server/problems.server";
import { readJsonIfAny } from "@/lib/server/json.server";
import { serverProblems } from "@/lib/server/copy";

/** The form's honeypot field: hidden from people, filled in by bots that fill in everything. */
const HONEYPOT_FIELD = "website";

/** Answers with a MarchRegisterResult, always 200. The logs leave out the email address. */
export async function POST(request: Request) {
  const body = await readJsonIfAny(request);
  if (body === undefined) problem(serverProblems.badBody({ from: "The march form" }));
  return NextResponse.json(await register(body ?? null, request));
}

async function register(input: unknown, request: Request): Promise<MarchRegisterResult> {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;

  // A bot is told it worked, so it has no reason to try again differently.
  const honeypot = raw[HONEYPOT_FIELD];
  if (typeof honeypot === "string" && honeypot.trim() !== "") {
    note("[march] Honeypot filled in; ignoring the sign-up.");
    return { ok: true };
  }

  const check = checkMarchRegistration(raw);
  if (!check.ok) return check;

  const { registration } = check;
  const event = marchEventId();
  const result = await addLumaGuest(event, {
    name: registration.name,
    email: registration.email,
    postcode: registration.postcode,
  });
  // Kept even when Luma didn't take them: they gave us their details. If it
  // can't be kept, Luma's answer still stands.
  await addFormEntry(MARCH_FORM, registration, [{ eventId: event, status: result.status }]).then(
    async (id) => {
      note(`[march] Kept sign-up ${id}: Luma ${result.status}.`);
      await sendBulkNotice(id, emailSettingsCopy.bulkNotice.where[MARCH_FORM], request);
    },
    (error: unknown) => problem(serverProblems.signUpNotKept(), error),
  );
  switch (result.status) {
    case "added":
      return { ok: true };
    case "skipped":
      // The person's own doing, or an admin's, on Luma's calendar, so not an
      // error: the note above logs it. Luma's own page, which the form
      // offers, still takes most of them.
      break;
    case "not-configured":
      problem(serverProblems.lumaNotConfigured());
      break;
    case "failed":
      // Reported where it failed (addLumaGuest).
      break;
  }
  return { ok: false, reason: "luma-failed" };
}

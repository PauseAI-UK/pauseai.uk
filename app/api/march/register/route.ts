// The march sign-up's endpoint (SignupForm posts to it): checks the form and
// registers the person for the march (registerForMarch). A route rather
// than a Server Action: an action's ID changes with every build, so a page
// opened before a deploy couldn't register after it, where this address
// stays put.
import { NextResponse } from "next/server";
import { marchFormAsks } from "@/lib/content/march-form";
import { checkMarchRegistration, type MarchRegisterResult } from "@/lib/march-registration";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { registerForMarch } from "@/lib/events/march-register.server";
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

  const check = checkMarchRegistration(raw, marchFormAsks, (await currentOrganisation()).country);
  if (!check.ok) return check;

  // "skipped" is the person's own doing, or an admin's, on Luma's calendar, so not an error: Luma's own page,
  // which the form offers, still takes most of them.
  const status = await registerForMarch(check.registration, request);
  if (status === "added") return { ok: true };
  return { ok: false, reason: "luma-failed" };
}

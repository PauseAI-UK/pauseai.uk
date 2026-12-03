// PauseCon London 2027's sign-up form's endpoint (the form posts to it):
// past the spam check, it checks the form, registers the person on Luma for
// each day they ticked, and keeps their sign-up
// (lib/conferences/pausecon-london-2027.server.ts). A route rather than a
// Server Action: an action's ID changes with every build, so a page opened
// before a deploy couldn't sign up after it, where this address stays put.
import { NextResponse } from "next/server";
import type { PauseConSignupResult } from "@/lib/conferences/pausecon-london-2027";
import { signUpForPauseCon } from "@/lib/conferences/pausecon-london-2027.server";
import { readJsonIfAny } from "@/lib/server/json.server";
import { checkNotSpam } from "@/lib/server/outside-services/turnstile.server";

/** Answers with a PauseConSignupResult, always 200. */
export async function POST(request: Request) {
  const body = await readJsonIfAny(request);
  const fields = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  return NextResponse.json(await answer(fields, request));
}

async function answer(fields: Record<string, unknown>, request: Request): Promise<PauseConSignupResult> {
  const token = fields.turnstileToken;
  const spam = await checkNotSpam({ turnstileToken: typeof token === "string" ? token : undefined });
  if (!spam.drop && spam.reason) return { ok: false, reason: spam.reason };
  return signUpForPauseCon(fields, request);
}

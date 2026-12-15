// PauseCon UK 2027's sign-up form's endpoint (the form posts to it), which
// answers as the form's spec says (pauseConSignup,
// lib/conferences/pausecon-uk-2027.server.ts). A route rather than a
// Server Action: an action's ID changes with every build, so a page opened
// before a deploy couldn't sign up after it, where this address stays put.
import { NextResponse } from "next/server";
import { pauseConSignup } from "@/lib/conferences/pausecon-uk-2027.server";
import { answerSignupForm } from "@/lib/events/signup-form.server";
import { readJsonIfAny } from "@/lib/server/json.server";

/** Answers with a PauseConSignupResult, always 200. */
export async function POST(request: Request) {
  return NextResponse.json(await answerSignupForm(pauseConSignup, await readJsonIfAny(request), request));
}

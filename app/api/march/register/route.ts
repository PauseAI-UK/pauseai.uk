// PauseAI UK's next march's sign-up's endpoint (SignupForm posts to it),
// which answers as the march's form's spec says (marchSignupForm). A route
// rather than a Server Action: an action's ID changes with every build, so
// a page opened before a deploy couldn't register after it, where this
// address stays put.
import { NextResponse } from "next/server";
import { marchSignupForm } from "@/lib/events/march-register.server";
import { answerSignupForm } from "@/lib/events/signup-form.server";
import { serverProblems } from "@/lib/server/copy";
import { readJsonIfAny } from "@/lib/server/json.server";
import { problem } from "@/lib/server/problems.server";

/** Answers with a MarchRegisterResult, always 200. The logs leave out the email address. */
export async function POST(request: Request) {
  const body = await readJsonIfAny(request);
  if (body === undefined) problem(serverProblems.badBody({ from: "The march form" }));
  return NextResponse.json(await answerSignupForm(marchSignupForm("uk-2027-04"), body, request));
}

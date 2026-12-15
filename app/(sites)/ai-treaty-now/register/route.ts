// The March for an AI Treaty's sign-up's endpoint (TreatyRegisterForm posts
// to it), which answers as the march's form's spec says (marchSignupForm). A route rather than a Server Action: an action's ID
// changes with every build, so a page opened before a deploy couldn't
// register after it, where this address stays put. In AI Treaty Now's
// folder, so an address that serves every organisation's pages, such as a
// deploy preview's, knows the sign-up is AI Treaty Now's (organisationFor(),
// lib/site-hosts.ts).
import { NextResponse } from "next/server";
import { marchSignupForm } from "@/lib/events/march-register.server";
import { answerSignupForm } from "@/lib/events/signup-form.server";
import { serverProblems } from "@/lib/server/copy";
import { readJsonIfAny } from "@/lib/server/json.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { problem } from "@/lib/server/problems.server";
import { organisationFor, requestHost, TREATY_FILES } from "@/lib/site-hosts";

/** Answers with a MarchRegisterResult, always 200. The logs leave out the email address. */
export async function POST(request: Request) {
  const body = await readJsonIfAny(request);
  const organisation = organisationFor(requestHost(request.headers), TREATY_FILES);
  const result = await inOrganisation(organisation, async () => {
    if (body === undefined) problem(serverProblems.badBody({ from: "The march form" }));
    return answerSignupForm(marchSignupForm("treaty-2027-02"), body, request);
  });
  return NextResponse.json(result);
}

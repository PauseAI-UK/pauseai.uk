// The March to Freeze AI's sign-up's endpoint (FreezeRegisterForm posts
// to it), which answers as the march's form's spec says (marchSignupForm). A route rather than a Server Action: an action's ID
// changes with every build, so a page opened before a deploy couldn't
// register after it, where this address stays put. In Safe AI Alliance US's
// folder, so an address that serves every organisation's pages, such as a
// deploy preview's, knows the sign-up is Safe AI Alliance US's (organisationFor(),
// lib/site-hosts.ts).
import { NextResponse } from "next/server";
import { marchSignupForm } from "@/lib/events/march-register.server";
import { answerSignupForm } from "@/lib/events/signup-form.server";
import { serverProblems } from "@/lib/server/copy";
import { readJsonIfAny } from "@/lib/server/json.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { problem } from "@/lib/server/problems.server";
import { organisationFor, requestHost, ALLIANCE_FILES } from "@/lib/site-hosts";

/** Answers with a MarchRegisterResult, always 200. The logs leave out the email address. */
export async function POST(request: Request) {
  const body = await readJsonIfAny(request);
  const organisation = organisationFor(requestHost(request.headers), ALLIANCE_FILES);
  const result = await inOrganisation(organisation, async () => {
    if (body === undefined) problem(serverProblems.badBody({ from: "The march form" }));
    return answerSignupForm(marchSignupForm("freeze-2027-02"), body, request);
  });
  return NextResponse.json(result);
}

// The endpoint of each sign-up the March to Freeze AI's form makes but San
// Francisco's march's, whose own is beside this (../route.ts): New York's
// and London's marches', and each country's for no march (FREEZE_SIGNUPS), by the path
// the form sends it to. Each is answered for the organisation whose sign-up
// it is, whatever address it was sent to, so one for London is PauseAI
// UK's. A route rather than a Server Action, as ../route.ts is.
import { NextResponse } from "next/server";
import { freezeSignupAt } from "@/lib/events/freeze-signups";
import { answerFreezeSignup } from "@/lib/events/march-register.server";
import { readJsonIfAny } from "@/lib/server/json.server";

/**
 * Answers with a MarchRegisterResult, as 200; 404 at a path that's no
 * sign-up's. The logs leave out the email address.
 */
export async function POST(request: Request, { params }: { params: Promise<{ signup: string }> }) {
  const id = freezeSignupAt(`register/${(await params).signup}`);
  if (id === undefined) return new NextResponse(null, { status: 404 });
  return NextResponse.json(await answerFreezeSignup(id, await readJsonIfAny(request)));
}

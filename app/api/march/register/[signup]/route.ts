// The endpoint of each sign-up the March to Freeze AI's form makes on PauseAI
// UK's page (FREEZE_SIGNUPS), by its id, but London's march's, which is sent
// to the one above (../route.ts). Each is answered for the organisation whose
// sign-up it is, whatever address it was sent to, so San Francisco's, and one
// from any country but the UK, are March to Freeze AI's. A route rather than
// a Server Action, as ../route.ts is.
import { NextResponse } from "next/server";
import { answerFreezeSignup } from "@/lib/events/march-register.server";
import { readJsonIfAny } from "@/lib/server/json.server";

/**
 * Answers with a MarchRegisterResult, as 200; 404 at a path that's no
 * sign-up's. The logs leave out the email address.
 */
export async function POST(request: Request, { params }: { params: Promise<{ signup: string }> }) {
  const answer = await answerFreezeSignup((await params).signup, await readJsonIfAny(request));
  return answer ? NextResponse.json(answer) : new NextResponse(null, { status: 404 });
}

// PauseCon London 2027's nights form's endpoint (the form posts to it): it
// checks the form and keeps the nights and answers of the person whose link
// opened it (lib/conferences/pausecon-nights.server.ts). A route rather
// than a Server Action: an action's ID changes with every build, so a page
// opened before a deploy couldn't be sent after it, where this address
// stays put. The link is the check that it's them, so no spam check.
import { NextResponse } from "next/server";
import { sendPauseConNights } from "@/lib/conferences/pausecon-nights.server";
import { readJsonIfAny } from "@/lib/server/json.server";

/** Answers with a NightsResult, always 200. */
export async function POST(request: Request) {
  return NextResponse.json(await sendPauseConNights(await readJsonIfAny(request)));
}

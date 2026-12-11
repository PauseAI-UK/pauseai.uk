import { NextResponse } from "next/server";
import { type LumaWebhook, recordLumaWebhook, signedByLuma } from "@/lib/events/luma-webhooks.server";
import { note, problem } from "@/lib/server/problems.server";
import { parseJsonIfAny } from "@/lib/server/json.server";
import { eventProblems } from "@/lib/events/sent-copy";
import { inOrganisation } from "@/lib/server/organisation.server";

/**
 * Luma's webhook: someone unsubscribed from a calendar's emails, or
 * subscribed, kept for the organisation whose secret signed it. Says whether it recorded anything, in the answer and the
 * function's log. 500 on a failure to, so Luma sends it again.
 */
export async function POST(request: Request) {
  const body = await request.text();
  const signed = await signedByLuma(request, body);
  if (!signed) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const webhookId = request.headers.get("webhook-id");
  if (!webhookId) return NextResponse.json({ error: "No Webhook-Id" }, { status: 400 });
  const payload = parseJsonIfAny(body) as LumaWebhook | undefined;
  if (payload === undefined) return NextResponse.json({ error: "Not JSON" }, { status: 400 });
  try {
    const recorded = await inOrganisation(signed.organisation, () => recordLumaWebhook(payload, webhookId, signed.at));
    note(`Luma webhook ${webhookId}, ${payload.type}: ${recorded ? "recorded" : "nothing to record"}`);
    return NextResponse.json({ recorded });
  } catch (error) {
    problem(eventProblems.webhookNotRecorded(), error);
    return NextResponse.json({ error: "Not recorded" }, { status: 500 });
  }
}

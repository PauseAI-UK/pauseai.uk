import { NextResponse, type NextRequest } from "next/server";
import { config } from "@/lib/server/config.server";
import { webhookRoute, WHOSE_ADDRESS } from "@/lib/server/webhook-route.server";
import { isMeta, whatsAppApplied, whatsAppChanges, whatsAppHandlers } from "@/lib/broadcasts/whatsapp-webhooks.server";
import { WHATSAPP_SHAPES } from "@/lib/broadcasts/whatsapp-payloads.server";
import { verifyToken } from "@/lib/broadcasts/whatsapp-verify-token.mjs";
import { broadcastProblems } from "@/lib/broadcasts/copy";

/**
 * Meta checking the callback URL as it's set in the App Dashboard: it sends
 * the verify token (`npm run whatsapp:verify-token`), and gets back its
 * challenge if it's ours.
 */
export async function GET(request: NextRequest) {
  const secret = config.whatsappAppSecret;
  const params = request.nextUrl.searchParams;
  const ours =
    secret && params.get("hub.mode") === "subscribe" && params.get("hub.verify_token") === verifyToken(secret);
  if (!ours) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  return new Response(params.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } });
}

/**
 * WhatsApp's webhook: what became of texts, messages to us, stops and
 * resumes, and what it decided of templates
 * (lib/broadcasts/whatsapp-webhooks.server.ts). Says how many things it
 * changed.
 */
export const POST = webhookRoute({
  from: "WhatsApp",
  service: "whatsapp",
  // The Meta app's secret is the environment's, one for every call, so nothing in a call says whose it is.
  verify: (request: Request, body: string) => (isMeta(request, body) ? { organisation: WHOSE_ADDRESS } : undefined),
  // Meta gives a call no ID. Each status, message and decision is applied once by its own, but for a copy's
  // failure, whose event is added again, and an alert about our number or account, which staff are told of again.
  id: null,
  body: "json",
  events: whatsAppChanges,
  shapes: WHATSAPP_SHAPES,
  handlers: whatsAppHandlers,
  problems: { unreadable: broadcastProblems.whatsAppWebhookNotRecorded() },
  answer: whatsAppApplied,
});

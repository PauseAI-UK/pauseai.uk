import type { InboundEmail } from "@/lib/letters/inbound.server";

// Builds requests to the Postmark webhook routes, and what they carry, for their tests.
const WEBHOOK_AUTH = `Basic ${Buffer.from("postmark:hunter2").toString("base64")}`;

/** `authorization` null sends none. */
export function webhookRequest(path: string, payload: unknown, authorization: string | null = WEBHOOK_AUTH): Request {
  return new Request(`https://pauseai.uk${path}`, {
    method: "POST",
    headers: authorization
      ? { authorization, "content-type": "application/json" }
      : { "content-type": "application/json" },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

/** An email as Postmark's inbound webhook gives it, with every field it always has, but for what `more` says. */
export const inboundEmail = (more: Partial<InboundEmail> = {}): InboundEmail => ({
  MessageID: "inbound-1",
  OriginalRecipient: "",
  FromFull: { Email: "someone@example.org", Name: "" },
  ToFull: [],
  CcFull: [],
  BccFull: [],
  Subject: "Re: S",
  Date: "",
  Headers: [],
  ReplyTo: "",
  TextBody: "",
  Attachments: [],
  ...more,
});

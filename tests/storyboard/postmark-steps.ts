// Postmark's webhooks, as they post to a fixture build, and the test MP
// whose address bounces.
import { expect, type APIRequestContext } from "@playwright/test";
import type { PostmarkBounce } from "@/lib/email/postmark-webhooks.server";
import type { InboundEmail } from "@/lib/letters/inbound.server";
import { TEST_MPS } from "@/lib/politicians/test-mps";
import { inboundEmail } from "../postmark-webhooks";
import { BASE } from "./fixtures";

/** Basic auth for the Postmark webhooks, as a fixture build is configured. */
export const WEBHOOK_AUTH = `Basic ${Buffer.from("postmark:fixture-webhook-password").toString("base64")}`;

/** Bouncy McTestface MP, whose address doesn't exist. */
export const bouncy = TEST_MPS.find((mp) => mp.postcode === "ZZ99ZH")!;

export const BOUNCY_ADDRESS = "no-such-mailbox@pauseai.uk";

/** Posts a bounce or complaint to Postmark's bounce webhook, with what's the same in each. */
async function postProblem(
  request: APIRequestContext,
  record: Omit<PostmarkBounce, "RecordType" | "ID" | "Inactive"> & { RecordType: "Bounce" | "SpamComplaint" },
) {
  const res = await request.post(`${BASE}/api/postmark/bounce`, {
    headers: { Authorization: WEBHOOK_AUTH },
    data: { ID: 42, BouncedAt: "2026-10-16T12:00:00Z", Inactive: true, ...record },
  });
  expect(await res.json()).toEqual({ recorded: true });
}

/** Postmark's bounce webhook, as it posts one for a hard bounce of `messageId` from `address`: by default, of an email we can't place. */
export async function postBounce(
  request: APIRequestContext,
  { messageId = "not-one-of-ours", address = BOUNCY_ADDRESS }: { messageId?: string; address?: string } = {},
) {
  await postProblem(request, {
    RecordType: "Bounce",
    MessageID: messageId,
    Type: "HardBounce",
    Description: "The server was unable to deliver your message (ex: unknown user, mailbox not found).",
    Email: address,
    CanActivate: true,
  });
}

/** Postmark's spam complaint webhook, as it posts one when `email` marks an email of ours as spam. */
export async function postComplaint(request: APIRequestContext, email: string) {
  await postProblem(request, {
    RecordType: "SpamComplaint",
    MessageID: "not-one-of-ours",
    Type: "SpamComplaint",
    Description: "The subscriber explicitly marked this message as spam.",
    Email: email,
    CanActivate: false,
  });
}

/** Postmark's inbound webhook, as it posts an email to an old letter's own address; gives how many it was forwarded to. */
export async function inbound(
  request: APIRequestContext,
  address: string,
  email: Partial<InboundEmail>,
): Promise<number> {
  const res = await request.post(`${BASE}/api/postmark/inbound`, {
    headers: { Authorization: WEBHOOK_AUTH },
    data: inboundEmail({
      OriginalRecipient: address,
      ToFull: [{ Email: address, Name: "" }],
      Subject: "Re: Please back a pause",
      Date: "Fri, 16 Oct 2026 13:00:00 +0100",
      ...email,
    }),
  });
  return ((await res.json()) as { forwarded: number }).forwarded;
}

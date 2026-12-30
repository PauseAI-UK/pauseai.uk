import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { json, type Fake } from "../fake";
import { fixtureUuid } from "../fixture-uuid";

// Postmark's API: sending, taking an address off a stream's suppressions,
// and what the Keys page asks of a server's setup.

/** The server token a request carries. */
const tokenOf = (init: RequestInit | undefined) => new Headers(init?.headers).get("X-Postmark-Server-Token") ?? "";

/**
 * Whether a request is for March to Freeze AI's server: one with a token with
 * "alliance" in it, as its flows paste. Any other is PauseAI UK's, the
 * fixtures' POSTMARK_SERVER_TOKEN's (lib/server/fixtures/fixture-env.mjs).
 */
const allianceServer = (init: RequestInit | undefined) => /alliance/i.test(tokenOf(init));

/** A webhook as Postmark lists it, to PauseAI UK's address with the fixtures' user and password, sending `records`. */
const fixtureWebhook = (stream: string, records: string[]) => ({
  ID: stream === "broadcast" ? 2 : 1,
  Url: "https://pauseai.uk/api/postmark/bounce",
  MessageStream: stream,
  HttpAuth: { Username: "postmark", Password: "fixture-webhook-password" },
  Triggers: Object.fromEntries(
    ["Open", "Click", "Delivery", "Bounce", "SpamComplaint", "SubscriptionChange"].map((record) => [
      record,
      { Enabled: records.includes(record) },
    ]),
  ),
});

/**
 * Each server's setup: both have their streams as the site needs them;
 * PauseAI UK's has its webhooks, and March to Freeze AI's has none yet, as a
 * new server hasn't.
 */
function setup(pathname: string, searchParams: URLSearchParams, init: RequestInit | undefined): Response | undefined {
  const alliance = allianceServer(init);
  if (pathname === "/server") {
    const name = alliance ? `${ALLIANCE_HOST} website` : "pauseai.uk website";
    const id = alliance ? 2 : 1;
    return json({ ID: id, Name: name, ServerLink: `https://account.postmarkapp.com/servers/${id}/streams` });
  }
  if (pathname === "/message-streams") {
    const custom = { UnsubscribeHandlingType: "Custom" };
    const none = { UnsubscribeHandlingType: "None" };
    return json({
      MessageStreams: [
        { ID: "outbound", MessageStreamType: "Transactional", SubscriptionManagementConfiguration: none },
        { ID: "broadcast", MessageStreamType: "Broadcasts", SubscriptionManagementConfiguration: custom },
        { ID: "inbound", MessageStreamType: "Inbound", SubscriptionManagementConfiguration: none },
      ],
    });
  }
  if (pathname === "/webhooks") {
    const stream = searchParams.get("MessageStream") ?? "";
    const records = stream === "broadcast" ? ["Bounce", "SpamComplaint", "Delivery"] : ["Bounce", "SpamComplaint"];
    return json({ Webhooks: alliance ? [] : [fixtureWebhook(stream, records)] });
  }
  return undefined;
}

export const postmarkFake: Fake = ({ hostname, pathname, searchParams }, init) => {
  // Postmark accepts every email. What was sent is checked from the request
  // (Vitest) or the outbox (Playwright, lib/server/fixtures/outbox.ts). The
  // MessageID is made from the email, so the same letter gets the same id
  // every run: it shows on the staff letters page, which the storyboard
  // compares. Each letter's address ends in random digits, so they're left out.
  if (hostname === "api.postmarkapp.com" && pathname === "/email") {
    return json({
      To: "",
      SubmittedAt: new Date().toISOString(),
      MessageID: fixtureUuid(String(init?.body ?? "").replace(/\.\d{6}@/g, "@")),
      ErrorCode: 0,
      Message: "OK",
    });
  }
  const unsuppress =
    hostname === "api.postmarkapp.com" && pathname.match(/^\/message-streams\/[\w-]+\/suppressions\/delete$/);
  if (unsuppress) {
    const { Suppressions } = JSON.parse(String(init!.body)) as { Suppressions: { EmailAddress: string }[] };
    return json({
      Suppressions: Suppressions.map(({ EmailAddress }) => ({ EmailAddress, Status: "Deleted", Message: null })),
    });
  }
  return hostname === "api.postmarkapp.com" ? setup(pathname, searchParams, init) : undefined;
};

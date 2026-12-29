import "server-only";
import { z } from "zod";
import { config } from "@/lib/server/config.server";
import { randomUUID } from "node:crypto";
import { saveToOutbox } from "@/lib/server/fixtures/outbox";
import { flowDatabase } from "../flow-database.server";
import { bareAddress } from "@/lib/email-parsing/addresses";
import { kindOfStatus, OutsideFailure, retryAfterOf, type SendFault, type Shape } from "./outside-failure.server";
import { postmarkFake } from "@/lib/server/fixtures/fakes/postmark";
import { OutsideBinding } from "./outside-binding.server";
import { readJsonIfAny } from "../json.server";
import { note } from "../problems.server";

// The only file that talks to Postmark, over its HTTP API, as its binding.
// Not the postmark npm package: it makes its own requests, which would skip
// the fixtures in a Playwright build (docs/testing.md).

const SEND_URL = "https://api.postmarkapp.com/email";
/**
 * Postmark's streams, by what we call them: the transactional one, which
 * every email but a broadcast's copies is sent on; and the broadcast one,
 * for copies of broadcasts to supporters, which Postmark keeps apart, so
 * their complaints can't harm our letters' delivery
 * (https://postmarkapp.com/message-streams).
 */
const STREAMS = { transactional: "outbound", broadcast: "broadcast" } as const;
export type PostmarkStream = keyof typeof STREAMS;
const unsuppressUrl = (stream: string) => `https://api.postmarkapp.com/message-streams/${stream}/suppressions/delete`;
/** What Postmark's JSON says of a refusal: its code, and why. */
const REFUSAL = z.object({ ErrorCode: z.number(), Message: z.string() });
/** What Postmark's JSON says of an email it's asked to send: 0 for its code, with its ID, or a refusal, whose code never is. */
const SENT = z.union([
  z.object({ ErrorCode: z.literal(0), MessageID: z.string() }),
  REFUSAL.refine(({ ErrorCode }) => ErrorCode !== 0),
]);

/** What `body`, a refusal's, says: nothing for one that isn't Postmark's JSON, as a proxy's page of HTML isn't. */
function refusalIn(body: unknown): { ErrorCode?: number; Message?: string } {
  return REFUSAL.safeParse(body).data ?? {};
}

/**
 * Whether Postmark's answer of 404 or 422 says there's no such stream: 404
 * for an entity that isn't there, or 422 with its error 1226, "The message stream for the
 * provided ID was not found" (https://postmarkapp.com/developer/api/overview).
 * Its docs don't say which a stream's suppressions give, so either is
 * taken; a 422 for anything else isn't.
 */
async function noSuchStream(res: Response): Promise<boolean> {
  if (res.status === 404) return true;
  return refusalIn(await readJsonIfAny(res.clone())).ErrorCode === 1226;
}
/** Postmark's error for an address on the stream's suppression list. */
const INACTIVE_RECIPIENT = 406;
/** Postmark accepts this token, and answers as if it sent the email. */
const TEST_TOKEN = "POSTMARK_API_TEST";

export type Attachment = { Name: string; Content: string; ContentType: string };

export type Email = {
  From: string;
  To: string;
  Cc?: string;
  Bcc?: string;
  ReplyTo?: string;
  Subject: string;
  TextBody: string;
  HtmlBody?: string;
  /**
   * Which of its links Postmark sends through its own address to count the
   * clicks, in place of the server's setting: "None" leaves every link as
   * written. https://postmarkapp.com/developer/user-guide/tracking-links
   */
  TrackLinks?: "None" | "HtmlAndText" | "HtmlOnly" | "TextOnly";
  Attachments?: Attachment[];
  /** Shown in Postmark's activity log, and sent back with bounces. */
  Metadata?: Record<string, string>;
  /** Headers of its own, such as a Message-ID that replies can be matched to. */
  Headers?: { Name: string; Value: string }[];
  Tag?: string;
};

/**
 * The addresses a refusal of Postmark's names as inactive, bare. Its answer
 * has them only in its message ("Found inactive addresses: a@x.org,
 * b@y.org."), with no field for them
 * (https://postmarkapp.com/developer/api/overview#error-codes).
 */
function inactiveIn(message: string): string[] {
  const list = /Found inactive addresses: (.*?)\.(?:\s|$)/.exec(message)?.[1] ?? "";
  return list
    .split(",")
    .map((each) => bareAddress(each))
    .filter(Boolean);
}

/**
 * Postmark's errors for an account it won't send from, whatever the email:
 * one still pending approval, which may send only within its own domain
 * (412), and one not approved to send (413). It answers each 422, as it
 * does an email's own fault
 * (https://postmarkapp.com/developer/api/overview#error-codes).
 */
const ACCOUNT_NOT_APPROVED = [412, 413];

/**
 * Whose fault a failure of Postmark's is, for an email it was asked to send
 * (SendFault), from the statuses and codes its docs give
 * (https://postmarkapp.com/developer/api/overview). Till someone fixes it:
 * our token isn't set, so there's no status, or is refused (401), or the
 * account isn't approved. Passing by itself: a rate limit (429) and
 * Postmark's own errors (500, 503), and a 403, which its docs don't list.
 * Any other answer is about the email.
 */
function sendFaultOf(status: number, code: number | undefined): SendFault {
  if (status === 0 || status === 401) return "fix";
  if (code !== undefined && ACCOUNT_NOT_APPROVED.includes(code)) return "fix";
  return status === 403 || status === 429 || status >= 500 ? "later" : "message";
}

/**
 * Postmark failing: `code` is its ErrorCode and `said` its Message, where
 * it answered with them. With no status, nothing was asked, as the site's
 * token isn't set, which is unauthorised.
 */
export class PostmarkError extends OutsideFailure {
  /** Postmark refused because the address is suppressed: it bounced or complained before. */
  readonly inactive: boolean;
  /** The suppressed addresses its refusal names, which may be a Cc rather than the To; none if it names none. */
  readonly inactiveAddresses: string[];
  /** Whose fault it is, when it's a failure to send an email. */
  readonly sendFault: SendFault;
  constructor(message: string, code?: number, status = 0, said = "", retryAfter?: number) {
    super("postmark", status ? kindOfStatus(status) : "unauthorised", {
      status,
      serviceCode: code,
      said,
      message,
      retryAfter,
    });
    this.inactive = code === INACTIVE_RECIPIENT;
    this.inactiveAddresses = this.inactive ? inactiveIn(said) : [];
    this.sendFault = sendFaultOf(status, code);
  }
}

/** Postmark refusing what was asked at `url`, by its status and what its answer, `result`, says. */
function postmarkRefused(url: string, res: Response, result: { ErrorCode?: number; Message?: string }): PostmarkError {
  const what =
    url === SEND_URL
      ? "the email"
      : url.includes("/suppressions/")
        ? "to unsuppress the address"
        : `what was asked of ${new URL(url).pathname}`;
  return new PostmarkError(
    `Postmark refused ${what}: ${res.status} ${result.ErrorCode ?? ""} ${result.Message ?? ""}`.trim(),
    result.ErrorCode,
    res.status,
    result.Message,
    retryAfterOf(res),
  );
}

class Postmark extends OutsideBinding {
  readonly service = "postmark";
  readonly hosts = ["api.postmarkapp.com"];
  readonly fake = postmarkFake;
  readonly keyFrom = { organisation: "postmark" } as const;

  override async refusal(res: Response, url: string): Promise<PostmarkError> {
    return postmarkRefused(url, res, refusalIn(await readJsonIfAny(res)));
  }

  override notSet(): PostmarkError {
    return new PostmarkError("The organisation's Postmark server token is not set");
  }
}

const postmark = new Postmark();

/** Asks Postmark for `path` with the organisation's server token, and reads its answer, of `shape`. */
async function askPostmark<T>(path: string, shape: Shape<T>): Promise<T> {
  const asked = path.replace(/\?.*/, "");
  const res = await postmark.ask(`https://api.postmarkapp.com${path}`, {
    headers: { Accept: "application/json", "X-Postmark-Server-Token": await postmark.key() },
    asked,
  });
  return postmark.json(res, shape, asked);
}

/** The server the organisation's token is for: its name, and its page on Postmark. */
export async function postmarkServer(): Promise<{ name: string; link: string }> {
  const server = await askPostmark("/server", z.object({ Name: z.string(), ServerLink: z.string() }));
  return { name: server.Name, link: server.ServerLink };
}

/**
 * A stream of the server's, as far as the Keys page reads it: its ID, its
 * type, and who handles its unsubscribes, "Custom" where we do
 * (https://postmarkapp.com/developer/api/message-streams-api).
 */
export type PostmarkStreamSetup = { ID: string; MessageStreamType: string; unsubscribes: string };

const STREAM_LIST = z.object({
  MessageStreams: z.array(
    z.object({
      ID: z.string(),
      MessageStreamType: z.string(),
      SubscriptionManagementConfiguration: z.object({ UnsubscribeHandlingType: z.string() }),
    }),
  ),
});

/** The server's streams. */
export async function postmarkStreams(): Promise<PostmarkStreamSetup[]> {
  const { MessageStreams } = await askPostmark("/message-streams?MessageStreamType=All", STREAM_LIST);
  return MessageStreams.map((stream) => ({
    ID: stream.ID,
    MessageStreamType: stream.MessageStreamType,
    unsubscribes: stream.SubscriptionManagementConfiguration.UnsubscribeHandlingType,
  }));
}

/**
 * A webhook of a stream's, as far as the Keys page reads it: where it
 * sends, with the user and password it sends, and the kinds of record it
 * sends (https://postmarkapp.com/developer/api/webhooks-api).
 */
export type PostmarkWebhookSetup = { url: string; credentials: string; records: string[] };

const WEBHOOK_LIST = z.object({
  Webhooks: z.array(
    z.object({
      Url: z.string(),
      /** None for a webhook with no user and password. */
      HttpAuth: z.object({ Username: z.string(), Password: z.string() }).nullish(),
      Triggers: z.record(z.string(), z.object({ Enabled: z.boolean() })),
    }),
  ),
});

/** The webhooks of our stream `stream`. */
export async function postmarkWebhooks(stream: PostmarkStream): Promise<PostmarkWebhookSetup[]> {
  const { Webhooks } = await askPostmark(`/webhooks?MessageStream=${STREAMS[stream]}`, WEBHOOK_LIST);
  return Webhooks.map((webhook) => ({
    url: webhook.Url,
    credentials: `${webhook.HttpAuth?.Username ?? ""}:${webhook.HttpAuth?.Password ?? ""}`,
    records: Object.entries(webhook.Triggers)
      .filter(([, trigger]) => trigger.Enabled)
      .map(([record]) => record),
  }));
}

/** Postmark's ID of our stream `stream`. */
export function streamId(stream: PostmarkStream): string {
  return STREAMS[stream];
}

/** Letters to representatives are sent from here, and replies come back to it. */
export function lettersDomain(): string {
  return config.lettersMailDomain;
}

/**
 * Sends one email, on the transactional stream unless `stream` says the
 * broadcast one. Returns Postmark's MessageID.
 *
 * Emails that aren't really sent go to the outbox (lib/server/fixtures/outbox.ts)
 * instead, and the server log says which file: with DATA_FIXTURES=1, and in
 * the dev server without a real Postmark token. The outbox is OUTBOX_DIR, or
 * tmp/outbox in the dev server.
 */
export async function sendEmail(email: Email, stream: PostmarkStream = "transactional"): Promise<string> {
  const what = `Email${email.Tag ? ` "${email.Tag}"` : ""} to an address at ${email.To.replace(/^.*@|>$/g, "")}`;
  const body = { ...email, MessageStream: STREAMS[stream] };
  const dev = config.nodeEnv === "development";
  const outbox = config.outboxDir ?? (dev ? "tmp/outbox" : "");
  const fixtures = config.fixtures;
  const token = (await postmark.keyIfAny()) ?? "";
  const unsent = fixtures
    ? "DATA_FIXTURES=1"
    : !token
      ? "POSTMARK_SERVER_TOKEN isn't set"
      : token === TEST_TOKEN
        ? "POSTMARK_SERVER_TOKEN is Postmark's test token"
        : undefined;
  // The storyboard flow that sent it, so the flow finds its own among every flow's (lib/server/fixtures/outbox.ts).
  const flow = outbox ? await flowDatabase() : undefined;
  const saved = () =>
    outbox
      ? `Written to ${saveToOutbox(outbox, body, flow)} instead.`
      : "There's no outbox, so it isn't saved anywhere either.";

  // The dev server, without a real token, doesn't ask Postmark at all.
  if (unsent && !fixtures && dev) {
    log(`${what}: not sent, as ${unsent}. ${saved()}`);
    return randomUUID();
  }
  if (!token && !fixtures) throw postmark.notSet();
  const res = await postmark.ask(SEND_URL, {
    method: "POST",
    repeat: "once",
    // The fixture Postmark (DATA_FIXTURES=1) doesn't check the token.
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-Postmark-Server-Token": token || "fixture",
    },
    body: JSON.stringify(body),
  });
  const result = await postmark.json(res, SENT, "/email");
  if (!("MessageID" in result)) throw postmarkRefused(SEND_URL, res, result);
  const { MessageID } = result;
  log(
    unsent
      ? `${what}: not sent, as ${unsent}. ${fixtures ? saved() : ""}`.trim()
      : `${what}: sent through Postmark, MessageID ${MessageID}`,
  );
  return MessageID;
}

/**
 * Takes an address off both streams' suppression lists, so Postmark sends
 * to it again, as our block is one for every email. Postmark won't for a
 * spam complaint, and says so only in its
 * answer, which is ignored: if it still refuses, the next email learns that.
 * Throws if Postmark refuses, but for a broadcast stream the server doesn't
 * have (noSuchStream): nothing is suppressed on a stream that isn't there, and
 * unblocking mustn't wait for one to be made.
 * The dev server, without a real token, doesn't ask.
 */
export async function unsuppress(address: string): Promise<void> {
  const fixtures = config.fixtures;
  const token = (await postmark.keyIfAny()) ?? "";
  if (!fixtures && config.nodeEnv === "development" && (!token || token === TEST_TOKEN)) {
    log(`${address}: not taken off Postmark's suppression list, as there's no real POSTMARK_SERVER_TOKEN.`);
    return;
  }
  if (!token && !fixtures) throw postmark.notSet();
  for (const stream of Object.values(STREAMS)) {
    const url = unsuppressUrl(stream);
    const res = await postmark.ask(url, {
      // A broadcast stream the server doesn't have is read below (noSuchStream).
      answers: stream === STREAMS.broadcast ? [404, 422] : [],
      method: "POST",
      // An address taken off the list again stays off it.
      repeat: "same-result",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Postmark-Server-Token": token || "fixture",
      },
      body: JSON.stringify({ Suppressions: [{ EmailAddress: address }] }),
    });
    if (!res.ok && !(await noSuchStream(res))) throw await postmark.refusal(res, url);
  }
}

/** Says in the server log what happened to an email. Quiet in unit tests, which send plenty. */
function log(line: string): void {
  if (config.nodeEnv !== "test") note(line);
}

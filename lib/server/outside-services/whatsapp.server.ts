import "server-only";
import { z } from "zod";
import { createHmac, timingSafeEqual } from "node:crypto";
import { parseJsonIfAny } from "../json.server";
import { orFallback } from "./fallback.server";
import { kindOfStatus, OutsideFailure, retryAfterOf, type Shape } from "./outside-failure.server";
import { GRAPH_VERSION } from "./graph-api";
import { whatsAppFake } from "@/lib/server/fixtures/fakes/whatsapp";
import { OutsideBinding, type Repeat } from "./outside-binding.server";
import { whatsAppProblems } from "@/lib/server/outside-services/whatsapp-copy";

// The only file that talks to WhatsApp, through Meta's Cloud API, with our
// WhatsApp account's permanent token (WHATSAPP_TOKEN) and its ID
// (WHATSAPP_ACCOUNT_ID): our number, sending a template or words to a
// number, and the account's templates. Its webhook is signed with the Meta
// app's secret (WHATSAPP_APP_SECRET). Meta's docs:
// https://developers.facebook.com/documentation/business-messaging/whatsapp

const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

/** WhatsApp Manager, where staff see our number and account, opened at our account where its ID is set. */
export const managerLink = (accountId: string | undefined): string =>
  `https://business.facebook.com/wa/manage/home/${accountId ? `?waba_id=${accountId}` : ""}`;

/** What every call needs: the token, and the WhatsApp account's ID. */
export type WhatsAppKeys = { token: string; accountId: string };

/**
 * A call WhatsApp refused, with its error code, if it gave one, and its
 * reason: the words Meta writes for people, which say what to change
 * (`error_user_title`, `error_user_msg`), else its bare message.
 */
export class WhatsAppRequestError extends OutsideFailure {
  constructor(
    message: string,
    readonly code: number | null = null,
    readonly reason: string | null = null,
    status = 0,
    retryAfter?: number,
  ) {
    super("whatsapp", status ? kindOfStatus(status) : "refused", {
      status,
      retryAfter,
      message,
      ...(code !== null && { serviceCode: code }),
      ...(reason !== null && { said: reason }),
    });
  }
}

/** What Meta's JSON says of a refusal (https://developers.facebook.com/docs/graph-api/guides/error-handling). */
const REFUSAL = z.object({
  error: z.object({
    // Meta says which of these a refusal has only by its kind, so each may be missing.
    message: z.string().optional(),
    code: z.number().optional(),
    error_user_title: z.string().optional(),
    error_user_msg: z.string().optional(),
  }),
});

class WhatsApp extends OutsideBinding {
  readonly service = "whatsapp";
  readonly hosts = ["graph.facebook.com"];
  readonly fake = whatsAppFake;
  /** WhatsApp's keys, which lib/broadcasts/providers.server.ts reads with the number they send from. */
  readonly keyFrom = { handedIn: "the keys come with the number they send from (TextBackend)" };

  /** A call WhatsApp refused, with its code and its words for people, which say what to change. */
  override async refusal(res: Response): Promise<WhatsAppRequestError> {
    // Nothing for an answer that isn't Meta's JSON, as a proxy's page of HTML isn't.
    const error = REFUSAL.safeParse(parseJsonIfAny(await res.text())).data?.error ?? {};
    // Meta's words for people, as "Invalid parameter" alone doesn't say which.
    const forPeople = [error.error_user_title, error.error_user_msg].filter(Boolean).join(": ");
    return new WhatsAppRequestError(
      `WhatsApp request failed with status ${res.status}: ${error.message ?? "no message"}${forPeople ? ` (${forPeople})` : ""}`,
      error.code ?? null,
      forPeople || error.message || null,
      res.status,
      retryAfterOf(res),
    );
  }
}

const whatsApp = new WhatsApp();

/** Calls `path` under the Graph API, with `body` as JSON, and gives its answer, of `shape`; throws on a refusal. */
async function graph<T>(
  keys: WhatsAppKeys,
  path: string,
  shape: Shape<T>,
  {
    body,
    bytes,
    headers,
    ...sent
  }: { body?: object; bytes?: Uint8Array<ArrayBuffer>; headers?: Record<string, string> } & (
    { method?: "GET"; repeat?: undefined } | { method: "POST" | "DELETE"; repeat: Repeat }
  ) = {},
): Promise<T> {
  const res = await whatsApp.ask(`${GRAPH}/${path}`, {
    ...sent,
    headers: {
      Authorization: `Bearer ${keys.token}`,
      ...(body && { "Content-Type": "application/json" }),
      ...headers,
    },
    ...(body && { body: JSON.stringify(body) }),
    ...(bytes && { body: bytes }),
    cache: "no-store",
  });
  return whatsApp.json(res, shape, path.replace(/\?.*/, ""));
}

/**
 * How many people a business may text a day outside a conversation they
 * started, by its messaging limit; null for no limit.
 * https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits
 */
const TIERS: Record<string, number | null> = {
  TIER_250: 250,
  TIER_1K: 1000,
  TIER_2K: 2000,
  TIER_10K: 10000,
  TIER_100K: 100000,
  TIER_UNLIMITED: null,
};

/** Our WhatsApp number: Meta's ID for it, which sends go to; the number, in international format; and its daily limit. */
export type BusinessNumber = { id: string; number: string; dailyLimit: number | null };

const LIMIT = z.object({ whatsapp_business_manager_messaging_limit: z.string() });

/**
 * The business's messaging limit, as asked of its number: the business
 * portfolio's, shared by every number in it. Empty if Meta doesn't say,
 * which is reported.
 */
async function messagingLimit(keys: WhatsAppKeys, numberId: string): Promise<string> {
  return orFallback(whatsAppProblems.whatsAppLimitUnknown(), "", async () => {
    const data = await graph(keys, `${numberId}?fields=whatsapp_business_manager_messaging_limit`, LIMIT);
    return data.whatsapp_business_manager_messaging_limit;
  });
}

const NUMBERS = z.object({ data: z.array(z.object({ id: z.string(), display_phone_number: z.string() })) });

/**
 * The account's number, its first. Its daily limit is the lowest, 250, when
 * Meta gives none we know, so we never send more than it allows.
 */
export async function businessNumber(keys: WhatsAppKeys): Promise<BusinessNumber> {
  const data = await graph(keys, `${keys.accountId}/phone_numbers?fields=id,display_phone_number`, NUMBERS);
  const [first] = data.data;
  if (!first) throw new WhatsAppRequestError("The WhatsApp account has no phone number");
  const tier = await messagingLimit(keys, first.id);
  return {
    id: first.id,
    number: `+${first.display_phone_number.replace(/\D/g, "")}`,
    dailyLimit: Object.hasOwn(TIERS, tier) ? TIERS[tier] : 250,
  };
}

/** A template's named parameter, and its words for one person, or as an example. */
export type TemplateParam = { name: string; text: string };

/** What became of a send: WhatsApp's ID for the message, or its error code and why. */
export type WhatsAppSend = { sent: true; id: string } | { sent: false; code: number | null; reason: string };

/** What a send answers: the ID of the message it made. */
const SENT = z.object({ messages: z.array(z.object({ id: z.string() })) });

/** Sends `message` from our number to `to`, in international format. */
async function send(keys: WhatsAppKeys, from: string, to: string, message: object): Promise<WhatsAppSend> {
  try {
    const data = await graph(keys, `${from}/messages`, SENT, {
      method: "POST",
      repeat: "once",
      body: { messaging_product: "whatsapp", recipient_type: "individual", to: to.replace(/^\+/, ""), ...message },
    });
    const [sent] = data.messages;
    if (!sent) return { sent: false, code: null, reason: "WhatsApp gave no message ID" };
    return { sent: true, id: sent.id };
  } catch (error) {
    if (!(error instanceof WhatsAppRequestError)) throw error;
    return { sent: false, code: error.code, reason: error.message };
  }
}

/** A place a template's map shows: its name and address under the map, and its point. */
export type TemplatePlace = { name: string; address: string; latitude: number; longitude: number };

/** A template as a send fills it in: its name, its parameters, and the place or picture at its top, if any. */
export type TemplateSend = { name: string; params: TemplateParam[]; place?: TemplatePlace; picture?: string };

/**
 * Sends template `name`, in British English, its parameters filled in, from
 * our number `from` (its ID); with `place`, the place its map shows, which a
 * template with a place takes each time it's sent
 * (https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/components#location-header);
 * or with `picture`, the address of the picture at its top, which WhatsApp
 * fetches
 * (https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-media).
 */
export function sendTemplate(
  keys: WhatsAppKeys,
  from: string,
  to: string,
  template: TemplateSend,
): Promise<WhatsAppSend> {
  const { place, picture } = template;
  return send(keys, from, to, {
    type: "template",
    template: {
      name: template.name,
      language: { code: "en_GB" },
      components: [
        ...(place
          ? [
              {
                type: "header",
                parameters: [
                  {
                    type: "location",
                    location: {
                      latitude: String(place.latitude),
                      longitude: String(place.longitude),
                      name: place.name,
                      address: place.address,
                    },
                  },
                ],
              },
            ]
          : []),
        ...(picture ? [{ type: "header", parameters: [{ type: "image", image: { link: picture } }] }] : []),
        ...(template.params.length
          ? [
              {
                type: "body",
                parameters: template.params.map((param) => ({
                  type: "text",
                  parameter_name: param.name,
                  text: param.text,
                })),
              },
            ]
          : []),
      ],
    },
  });
}

/** Sends words of our own, which WhatsApp allows only within a day of the person's last message to us. */
export function sendText(keys: WhatsAppKeys, from: string, to: string, text: string): Promise<WhatsAppSend> {
  return send(keys, from, to, { type: "text", text: { body: text, preview_url: false } });
}

/**
 * Puts emoji `emoji` on message `messageId` in our chat with `to`, in place
 * of any we put there before; an empty one takes ours away. WhatsApp
 * delivers it to a message up to 30 days old, at any time, and says only
 * that it was sent, or later that it failed (error 131009).
 */
export function sendReaction(
  keys: WhatsAppKeys,
  from: string,
  to: string,
  messageId: string,
  emoji: string,
): Promise<WhatsAppSend> {
  return send(keys, from, to, { type: "reaction", reaction: { message_id: messageId, emoji } });
}

/** A template's button: its words, and for a link button, the address it opens. */
export type TemplateButton = { text: string; url?: string };

/**
 * Words to send for approval as a marketing template, with a footer saying
 * how to stop; with `header`, a place at its top, whose map each send
 * gives, or a picture, approved by the example whose upload `example` is
 * (uploadExample), each send giving its own; and its buttons, reply buttons
 * before link buttons, as WhatsApp takes them.
 */
export type NewTemplate = {
  name: string;
  body: string;
  examples: TemplateParam[];
  footer: string;
  header?: { kind: "location" } | { kind: "image"; example: string };
  buttons?: TemplateButton[];
};

/**
 * Uploads a picture for a template's approval, by Meta's Resumable Upload
 * API, through the Meta app `appId`: a session for the file, then the file
 * itself into it. Gives the handle a template's example names it by
 * (https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-media).
 */
export async function uploadExample(
  keys: WhatsAppKeys,
  appId: string,
  file: { name: string; type: string; content: Uint8Array<ArrayBuffer> },
): Promise<string> {
  const query = new URLSearchParams({
    file_name: file.name,
    file_length: String(file.content.length),
    file_type: file.type,
  });
  const session = await graph(keys, `${appId}/uploads?${query}`, z.object({ id: z.string() }), {
    method: "POST",
    repeat: "once",
  });
  const uploaded = await graph(keys, session.id, z.object({ h: z.string() }), {
    method: "POST",
    repeat: "once",
    bytes: file.content,
    headers: { Authorization: `OAuth ${keys.token}`, file_offset: "0" },
  });
  return uploaded.h;
}

/** What Meta says of a template just sent for approval. */
const NEW_TEMPLATE = z.object({ id: z.string(), status: z.string(), category: z.string() });

/** Sends new words for approval; gives WhatsApp's ID for the template, and its status and category so far. */
export async function createTemplate(
  keys: WhatsAppKeys,
  template: NewTemplate,
): Promise<{ id: string; status: string; category: string }> {
  return graph(keys, `${keys.accountId}/message_templates`, NEW_TEMPLATE, {
    method: "POST",
    // A second of the same name is refused.
    repeat: "once",
    body: {
      name: template.name,
      language: "en_GB",
      category: "MARKETING",
      parameter_format: "NAMED",
      components: [
        ...(template.header?.kind === "location" ? [{ type: "HEADER", format: "LOCATION" }] : []),
        ...(template.header?.kind === "image"
          ? [{ type: "HEADER", format: "IMAGE", example: { header_handle: [template.header.example] } }]
          : []),
        {
          type: "BODY",
          text: template.body,
          ...(template.examples.length && {
            example: {
              body_text_named_params: template.examples.map((param) => ({
                param_name: param.name,
                example: param.text,
              })),
            },
          }),
        },
        { type: "FOOTER", text: template.footer },
        ...(template.buttons?.length
          ? [
              {
                type: "BUTTONS",
                buttons: template.buttons.map((button) =>
                  button.url === undefined
                    ? { type: "QUICK_REPLY", text: button.text }
                    : { type: "URL", text: button.text, url: button.url },
                ),
              },
            ]
          : []),
      ],
    },
  });
}

/** Deletes template `name`, taking back words still waiting for approval. */
export async function deleteTemplate(keys: WhatsAppKeys, name: string): Promise<void> {
  await graph(
    keys,
    `${keys.accountId}/message_templates?name=${encodeURIComponent(name)}`,
    z.object({ success: z.boolean() }),
    {
      method: "DELETE",
      // Asked again, a template already deleted is a refusal, though the first did it.
      repeat: "once",
    },
  );
}

/** A template as WhatsApp has it. */
export type MetaTemplate = {
  id: string;
  name: string;
  status: string;
  category: string;
  rejectedReason: string | null;
};

const TEMPLATES = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      status: z.string(),
      category: z.string(),
      /** None for one Meta hasn't rejected. */
      rejected_reason: z.string().nullish(),
    }),
  ),
  /** None for an account with no templates. */
  paging: z
    .object({
      cursors: z.object({ after: z.string() }),
      /** None on the last page. */
      next: z.string().optional(),
    })
    .optional(),
});

/** Every template of the account, a page of 100 at a time. */
export async function listTemplates(keys: WhatsAppKeys): Promise<MetaTemplate[]> {
  const templates: MetaTemplate[] = [];
  let after = "";
  for (;;) {
    const data = await graph(
      keys,
      `${keys.accountId}/message_templates?fields=id,name,status,category,rejected_reason&limit=100${after}`,
      TEMPLATES,
    );
    for (const { rejected_reason, ...template } of data.data) {
      templates.push({ ...template, rejectedReason: rejected_reason ?? null });
    }
    if (!data.paging?.next) return templates;
    after = `&after=${encodeURIComponent(data.paging.cursors.after)}`;
  }
}

/** Whether a webhook's body is signed with the app's secret, as its X-Hub-Signature-256 says. */
export function signedByMeta(appSecret: string, body: string, signature: string | null): boolean {
  const expected = Buffer.from(`sha256=${createHmac("sha256", appSecret).update(body).digest("hex")}`);
  const given = Buffer.from(signature ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

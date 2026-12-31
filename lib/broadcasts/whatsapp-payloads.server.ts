import "server-only";
import { z } from "zod";
import type { Shape } from "@/lib/server/outside-services/outside-failure.server";

// What each of WhatsApp's webhooks carries, as far as we read it, by the
// field it says changed (./whatsapp-webhooks.server.ts applies each).
// https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference

/** A webhook's body: the changes it carries, each of a field, with the value its field has. */
export const ENVELOPE = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          field: z.string(),
          // Whatever the field's value is, which WHATSAPP_SHAPES checks for each field we handle.
          value: z.unknown(),
        }),
      ),
    }),
  ),
});

const STATUS = z.object({
  id: z.string(),
  status: z.string(),
  timestamp: z.string(),
  recipient_id: z.string(),
  /** None unless it failed. */
  errors: z.array(z.object({ code: z.number(), title: z.string() })).optional(),
});
export type Status = z.infer<typeof STATUS>;

const MESSAGE = z.object({
  id: z.string(),
  // Meta leaves out the number of someone with a WhatsApp username who hasn't shared it. Everything we keep of a
  // message is by its number, so one without fails, and is kept as an error.
  from: z.string(),
  timestamp: z.string(),
  type: z.string(),
  // Each of the rest but `context` is there only for a message of its type.
  text: z.object({ body: z.string() }).optional(),
  /** A button pressed on a template that has one, such as one made in WhatsApp Manager. */
  button: z.object({ text: z.string() }).optional(),
  /** A button or a row of a list pressed on a message of ours that offered them, whichever it was. */
  interactive: z
    .object({
      button_reply: z.object({ title: z.string() }).optional(),
      list_reply: z.object({ title: z.string() }).optional(),
    })
    .optional(),
  // A file has a caption only if one was written, and a voice note says it is one.
  image: z.object({ caption: z.string().optional() }).optional(),
  video: z.object({ caption: z.string().optional() }).optional(),
  document: z.object({ caption: z.string().optional(), filename: z.string().optional() }).optional(),
  audio: z.object({ voice: z.boolean().optional() }).optional(),
  /** A place has a name and an address only if it was picked, rather than dropped as a pin. */
  location: z
    .object({
      name: z.string().optional(),
      address: z.string().optional(),
      latitude: z.number(),
      longitude: z.number(),
    })
    .optional(),
  /** Contact cards, which hold only what the person who sent them had. */
  contacts: z
    .array(
      z.object({
        name: z.object({ formatted_name: z.string() }),
        phones: z.array(z.object({ phone: z.string().optional() })).optional(),
        emails: z.array(z.object({ email: z.string().optional() })).optional(),
      }),
    )
    .optional(),
  /** The message of ours reacted to, and the emoji; no emoji when the reaction is taken back. */
  reaction: z.object({ message_id: z.string(), emoji: z.string().optional() }).optional(),
  /** A kind WhatsApp can't pass on, which it doesn't always name. */
  unsupported: z.object({ type: z.string().optional() }).optional(),
  /** The message this one quotes, or for one forwarded to us, no ID. */
  context: z.object({ id: z.string().optional() }).optional(),
});
export type WhatsAppMessage = z.infer<typeof MESSAGE>;

const PREFERENCE = z.object({
  wa_id: z.string(),
  category: z.string(),
  value: z.string(),
  timestamp: z.union([z.string(), z.number()]),
});
export type Preference = z.infer<typeof PREFERENCE>;

/** A change staff are told of, whose fields its notification picks from. */
const ALERT = z.record(z.string(), z.unknown());

/**
 * What a change carries, by the field that changed, as Meta names it. These
 * are the fields the site handles, which are the ones its webhook is
 * subscribed to (docs/operations.md).
 */
export const WHATSAPP_SHAPES = {
  messages: z.object({
    // A change has statuses, or messages with who sent them.
    statuses: z.array(STATUS).optional(),
    messages: z.array(MESSAGE).optional(),
    contacts: z
      .array(
        z.object({
          // Left out where a message's number is.
          wa_id: z.string().optional(),
          // Left out for someone whose profile WhatsApp doesn't give.
          profile: z.object({ name: z.string().optional() }).optional(),
        }),
      )
      // Left out of a failed status.
      .optional(),
  }),
  user_preferences: z.object({ user_preferences: z.array(PREFERENCE) }),
  message_template_status_update: z.object({
    event: z.string(),
    message_template_name: z.string(),
    /** Null, or left out, for one that wasn't rejected. */
    reason: z.string().nullish(),
  }),
  template_category_update: z.object({ message_template_name: z.string(), new_category: z.string() }),
  // https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/message_template_quality_update
  message_template_quality_update: z.object({ message_template_name: z.string(), new_quality_score: z.string() }),
  phone_number_quality_update: ALERT,
  account_update: ALERT,
} satisfies Record<string, Shape<unknown>>;

/** A number as WhatsApp gives it, its digits alone, in our international format. */
export function numberOf(waId: string): string {
  return `+${waId.replace(/\D/g, "")}`;
}

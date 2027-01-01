import "server-only";
import { query, type Queryable } from "@/lib/server/db.server";
import type { Purpose } from "./purposes";
import type { SendEventKind } from "./send-events";
import { PROVIDERS, providersOn, sqlList, type ProviderOf } from "@/lib/providers";

// The send log (sends): a row for each email and text the site sends, with
// the message it sent, where the site keeps one, and what its provider said
// of it later (send_events). An email's send is logged by its own send
// (email.server.ts); a text's here.

/** The kinds of message the site keeps that a text sends, each with its column in `sends`. */
export const SENT_MESSAGES = {
  copy: "broadcast_message_id",
  answer: "broadcast_answer_id",
  "waiting-room": "waiting_room_message_id",
} as const;
export type SentMessageKind = keyof typeof SENT_MESSAGES;

/** The message a send sent, by its kind and ID; or none, where the site keeps none. */
export type SendOf = { kind: SentMessageKind; id: number } | null;

const KINDS = Object.keys(SENT_MESSAGES) as SentMessageKind[];

/**
 * A text's send: what it was for, the provider that sent it, from our number
 * to theirs, the provider's ID for it if it went, and its message.
 */
export type TextSendRecord = {
  purpose: Purpose;
  provider: ProviderOf<"text">;
  from: string;
  to: string;
  messageId: string | null;
  of: SendOf;
};

/** Keeps a text's send: sent, if its provider gave an ID for it, or failed. Its ID. */
export async function keepTextSend(
  { purpose, provider, from, to, messageId, of }: TextSendRecord,
  db?: Queryable,
): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO sends (purpose, provider, went_as, from_address, address, outcome, message_id,
       ${KINDS.map((kind) => SENT_MESSAGES[kind]).join(", ")})
     VALUES ($1, $9, $10, $2, $3, $4, $5, $6, $7, $8) RETURNING id::int AS id`,
    [
      purpose,
      from,
      to,
      messageId === null ? "failed" : "sent",
      messageId,
      ...KINDS.map((kind) => (of?.kind === kind ? of.id : null)),
      provider,
      PROVIDERS[provider].sendsAs,
    ],
    db,
  );
  return id;
}

/** Keeps what a provider said of send `sendId` at `at`, once of each kind, as a provider may say it twice. */
export async function addSendEvent(
  sendId: number,
  kind: SendEventKind,
  at: Date,
  details: Record<string, unknown> = {},
  db?: Queryable,
): Promise<void> {
  await query(
    `INSERT INTO send_events (send_id, kind, at, details)
     SELECT $1, $2::text, $3, $4 WHERE NOT EXISTS (SELECT 1 FROM send_events WHERE send_id = $1 AND kind = $2)`,
    [sendId, kind, at, JSON.stringify(details)],
    db,
  );
}

/** A text of ours, by WhatsApp's ID for it: its send, and the message it sent. */
export type TextSend = { id: number; of: SendOf };

/** The send of the text WhatsApp knows as `messageId`, if it's ours. */
export async function textSendBy(messageId: string): Promise<TextSend | undefined> {
  const [send] = await query<{ id: number } & Record<SentMessageKind, number | null>>(
    `SELECT id::int AS id, ${KINDS.map((kind) => `${SENT_MESSAGES[kind]}::int AS "${kind}"`).join(", ")}
     FROM sends WHERE message_id = $1 AND provider IN (${sqlList(providersOn("text"))})`,
    [messageId],
  );
  if (!send) return undefined;
  const kind = KINDS.find((each) => send[each] !== null);
  return { id: send.id, of: kind ? { kind, id: send[kind]! } : null };
}

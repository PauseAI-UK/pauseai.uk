import "server-only";
import { BROADCAST_SEND_BY, DEFAULT_SEND_BY, type BroadcastChannel, type BroadcastSendBy } from "./broadcasts";
import { config } from "@/lib/server/config.server";
import { FIXTURE_KEYS } from "@/lib/server/fixtures/whatsapp";
import { businessNumber, type BusinessNumber, type WhatsAppKeys } from "@/lib/server/outside-services/whatsapp.server";
import { problem } from "@/lib/server/problems.server";
import { broadcastProblems } from "./copy";

/**
 * WhatsApp's keys, where they're set. A fixture build without them uses the
 * fake's, as it needs no keys for any other service: its every call goes to
 * the fakes (outside-fetch.server.ts), so they can't reach Meta.
 */
export function whatsAppKeys(): WhatsAppKeys | undefined {
  const token = config.whatsappToken;
  const accountId = config.whatsappAccountId;
  if (token && accountId) return { token, accountId };
  return config.fixtures ? FIXTURE_KEYS : undefined;
}

/** What sends texts: WhatsApp's keys, and our number there. */
export type TextBackend = { keys: WhatsAppKeys; number: BusinessNumber };

/** How long our number and its daily limit are kept once Meta has said them: the number never changes, and the limit seldom. */
export const NUMBER_KEPT_MS = 10 * 60_000;

/**
 * Our number as Meta last said it, for each set of keys, and when it was
 * asked: kept in this server's memory, so the many things that need it
 * (a broadcast's page, its changes, the sending) ask Meta once in
 * NUMBER_KEPT_MS, not each time, and those that ask at once share the one
 * question. One Meta didn't answer isn't kept, so the next asks again.
 */
const numbers = new Map<string, { at: number; number: Promise<BusinessNumber> }>();

/** Forgets the number Meta said, so the next to need it asks: for a test, which sets Meta's answers its own way. */
export function forgetNumbers(): void {
  numbers.clear();
}

/** Where the number for these keys is kept. */
const numberKey = (keys: WhatsAppKeys) => `${keys.accountId} ${keys.token}`;

/** Our number, as kept, or asked of Meta now. */
function numberFor(keys: WhatsAppKeys): Promise<BusinessNumber> {
  const kept = numbers.get(numberKey(keys));
  if (kept && Date.now() - kept.at < NUMBER_KEPT_MS) return kept.number;
  const number = businessNumber(keys);
  numbers.set(numberKey(keys), { at: Date.now(), number });
  return number;
}

/**
 * What sends texts, if anything does here; undefined too while WhatsApp
 * doesn't answer, which is reported, and isn't kept, so the next asks again.
 */
export async function textBackend(): Promise<TextBackend | undefined> {
  const keys = whatsAppKeys();
  if (!keys) return undefined;
  try {
    return { keys, number: await numberFor(keys) };
  } catch (error) {
    numbers.delete(numberKey(keys));
    problem(broadcastProblems.whatsAppUnanswered(), error);
    return undefined;
  }
}

/**
 * Whether a broadcast by `channel` can be sent: an email by `sendBy`, if
 * that's available yet, by what a new one is unless it says; a text where
 * WhatsApp's keys are set.
 */
export function channelSends(channel: BroadcastChannel, sendBy: BroadcastSendBy = DEFAULT_SEND_BY): boolean {
  return channel === "email" ? BROADCAST_SEND_BY[sendBy].available : Boolean(whatsAppKeys());
}

/** Our WhatsApp number, as texts appear from it, if it can be had. */
export async function textSenderNumber(): Promise<string | null> {
  return (await textBackend())?.number.number ?? null;
}

import "server-only";
import {
  channelOf,
  firstProvider,
  isTextProvider,
  wentAsOf,
  type Channel,
  type Provider,
  type ProviderOf,
  type PROVIDERS,
} from "@/lib/providers";
import { currentOrganisation } from "@/lib/server/organisation.server";
import type { Purpose } from "@/lib/email/purposes";
import { GMAIL_DAILY_LIMIT, gmailAccount } from "@/lib/email/gmail-accounts.server";
import { unsuppressAtPostmark } from "@/lib/email/email.server";
import type { ChannelResult, DidNotGo, SendMessage } from "@/lib/letters/channels.server";
import { gmailLeftToday, sendByGmail, sendByPostmarkBroadcast } from "@/lib/mailings/channels.server";
import { now } from "@/lib/now";
import { config } from "@/lib/server/config.server";
import { query } from "@/lib/server/db.server";
import { FIXTURE_KEYS } from "@/lib/server/fixtures/whatsapp";
import { GMAIL_SEND_GAP_MS } from "@/lib/server/outside-services/gmail.server";
import {
  businessNumber,
  sendReaction,
  sendTemplate,
  sendText,
  type BusinessNumber,
  type WhatsAppKeys,
} from "@/lib/server/outside-services/whatsapp.server";
import { problem } from "@/lib/server/problems.server";
import { broadcastProblems } from "./copy";
import type { BroadcastSkipReason } from "./statuses";
import { markUnreachable } from "./unreachable.server";
import { recordTextStop } from "./text-stops.server";
import { textSent } from "./whatsapp-texts.server";
import type { SendOf } from "@/lib/email/sends.server";
import type { MailingRecipientValues } from "@/lib/mailings/doc";
import { whatsAppCopies, whatsAppTest, type SendTemplate, type TextCopies } from "./whatsapp-broadcasts.server";
import type { WrittenBroadcast } from "./written.server";

// What each provider does (PROVIDERS, lib/providers.ts, says what each is):
// whether it can send, how many and how fast, sending a broadcast's copy,
// lifting its own block on an address, and what a refusal of a copy does,
// which the sending and the provider's webhook share. Each provider has its
// entry in COPY_PROVIDERS, and one left out, or one missing a part, is a
// type error. WhatsApp's keys are here too, as everything that texts reads
// them: set on the live site alone, and a fixture build's fake's.

/**
 * WhatsApp's keys, where they're set, for the organisation in hand: the
 * environment's, so only an organisation that reads its keys from there
 * (`environmentKeys`) has them, and any other sends no texts. A fixture
 * build without them uses the fake's, as it needs no keys for any other
 * service: its every call goes to the fakes (outside-fetch.server.ts), so
 * they can't reach Meta.
 */
export async function whatsAppKeys(): Promise<WhatsAppKeys | undefined> {
  if (!(await currentOrganisation()).environmentKeys) return undefined;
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
  const keys = await whatsAppKeys();
  if (!keys) return undefined;
  try {
    return { keys, number: await numberFor(keys) };
  } catch (error) {
    numbers.delete(numberKey(keys));
    problem(broadcastProblems.whatsAppUnanswered(), error);
    return undefined;
  }
}

/** Our WhatsApp number, as texts appear from it, if it can be had. */
export async function textSenderNumber(): Promise<string | null> {
  return (await textBackend())?.number.number ?? null;
}

/**
 * How many more people texts can reach today: our number's daily limit,
 * less those texted in the last day, as Meta doesn't say how many it has
 * used and nothing else sends from it; null for no limit.
 */
async function textsLeftToday(provider: ProviderOf<"text">, dailyLimit: number | null): Promise<number | null> {
  if (dailyLimit === null) return null;
  const [{ n }] = await query<{ n: number }>(
    `SELECT count(DISTINCT c.address)::int AS n FROM broadcast_messages c JOIN mailings m ON m.id = c.mailing_id
     WHERE m.provider = $1 AND c.sent_at > now() - interval '1 day'`,
    [provider],
  );
  return Math.max(0, dailyLimit - n);
}

/** A copy not sent, as expected, and why, kept with it (broadcast_messages.skip_reason). */
export async function skip(id: number, reason: BroadcastSkipReason): Promise<void> {
  await query(
    "UPDATE broadcast_messages SET status = 'skipped', skip_reason = $2, sending_since = NULL WHERE id = $1",
    [id, reason],
  );
}

/**
 * A copy failed, with an event on its newest send saying so and why: what
 * its provider said, or that its send never finished; at `at`, when its
 * provider said so, or now. A copy with no send logged, as its run stopped
 * before it could log one, gets one, failed.
 */
export async function fail(id: number, why: Record<string, unknown>, at?: Date): Promise<void> {
  await query("UPDATE broadcast_messages SET status = 'failed', sending_since = NULL WHERE id = $1", [id]);
  await saidOf(id, why, at ?? now());
}

/** How long WhatsApp asks a copy to wait when the person has had enough marketing messages lately. */
const HELD_HOURS = 24;

/**
 * Puts back a copy WhatsApp held, as the person has had enough marketing
 * messages lately, to go no sooner than a day from now, while its
 * broadcast still has time to send.
 */
async function holdCopy(copyId: number): Promise<void> {
  await query(
    `UPDATE broadcast_messages SET status = 'scheduled', sending_since = NULL, handed_at = NULL,
       sent_at = NULL, not_before = now() + make_interval(hours => $2)
     WHERE id = $1`,
    [copyId, HELD_HOURS],
  );
}

/**
 * A copy its provider refused: its ID and address or number, and whether its
 * broadcast is still sending, so it can go again later; when the refusal
 * came, and the provider's ID for it, which a stop it makes is kept by; and
 * what the provider said of it, as its history keeps it, where a report
 * says (WhatsApp's code and words, by its webhook), or none, for a send's
 * own refusal, whose words are in its `detail`.
 */
export type RefusedCopy = {
  id: number;
  address: string;
  sending: boolean;
  at: Date;
  ref: string;
  said: Record<string, unknown> | null;
};

/**
 * What a provider's refusal of a copy does, whether its send said it or a
 * report came later by its webhook, so both do the same: an address
 * blocked, or a number not on WhatsApp, skips it; the person having stopped
 * marketing messages is their stop, and skips it; one held for a day goes
 * then, while its broadcast is sending; anything else fails it. What the
 * provider said of one it couldn't deliver, or failed, is in its history.
 */
const refusedBy =
  (provider: Provider) =>
  async (copy: RefusedCopy, unsent: DidNotGo): Promise<void> => {
    switch (unsent.why) {
      case "blocked":
        return skip(copy.id, "blocked");
      case "unreachable":
        await markUnreachable(provider, copy.address, copy.id);
        await skip(copy.id, "unreachable");
        if (copy.said) await saidOf(copy.id, copy.said, copy.at);
        return;
      case "stopped":
        // Only a text provider refuses a copy as the person stopped its texts, which is their stop.
        if (isTextProvider(provider))
          await recordTextStop(provider, copy.address, "refused", copy.ref, copy.at, copy.id);
        return skip(copy.id, "unsubscribed");
      case "held":
        // Its broadcast has stopped trying: there's no later for it.
        return copy.sending ? holdCopy(copy.id) : fail(copy.id, copy.said ?? {}, copy.at);
      // A report that a copy taken has failed after all, as a send can't say "later" of one it took.
      case "later":
      case "refused":
        return fail(copy.id, copy.said ?? { reason: unsent.detail }, copy.at);
    }
  };

/**
 * Keeps on a copy's newest send that it failed at `at`, with what its
 * provider said of it, as it said it; on a send logged for it then, failed,
 * if it has none.
 */
async function saidOf(id: number, said: Record<string, unknown>, at: Date): Promise<void> {
  await query(
    `WITH newest AS (
       SELECT s.id FROM sends s WHERE s.broadcast_message_id = $1 ORDER BY s.at DESC, s.id DESC LIMIT 1
     ), made AS (
       INSERT INTO sends (at, purpose, provider, went_as, address, outcome, broadcast_message_id)
       SELECT $3, 'broadcast', m.provider, ${wentAsOf("m.provider")}, c.address, 'failed', c.id
       FROM broadcast_messages c JOIN mailings m ON m.id = c.mailing_id
       WHERE c.id = $1 AND NOT EXISTS (SELECT 1 FROM newest)
       RETURNING id
     )
     INSERT INTO send_events (send_id, kind, details, at)
     SELECT id, 'failed', $2, $3 FROM (SELECT id FROM newest UNION ALL SELECT id FROM made) s`,
    [id, JSON.stringify(said), at],
  );
}

/**
 * Sends a WhatsApp template, filled in, to `to`, as copy `copyId`, or none
 * for a test; later, having asked WhatsApp nothing, where it didn't answer
 * for our number just now (reported), as it may next time.
 */
export const sendWhatsAppTemplate: SendTemplate = async (to, template, purpose, copyId) => {
  const backend = await textBackend();
  if (!backend) return { sent: false, why: "later", fixNeeded: false, detail: "WhatsApp didn't answer" };
  const of = copyId === null ? null : ({ kind: "copy", id: copyId } as const);
  const text = { purpose, from: backend.number.number, to, of };
  return (await textSent(text, () => sendTemplate(backend.keys, backend.number.id, to, template))).result;
};

/** What every provider does. */
type ProviderBase = {
  /** Whether broadcasts by it can be sent for the organisation in hand at all: by WhatsApp only where it has its keys. */
  sendsHere(): Promise<boolean>;
  /** Whether it can send from `from` now: a Gmail only while it's connected, WhatsApp while it answers. */
  ready(from: string): Promise<boolean>;
  /** How many it sends from one account in a day; null for no limit of ours. */
  dailyLimit(): Promise<number | null>;
  /** How many more it can send from `from` today; null for no limit. */
  remainingToday(from: string): Promise<number | null>;
  /** The ms it keeps between two sends. */
  gapMs: number;
  /** Lifts its own block on an address, as staff unblock it; null where it keeps none of its own. */
  unsuppress: ((address: string) => Promise<void>) | null;
  /** What its refusal of a copy does, at the send or by its webhook (applyRefusal). */
  applyRefusal(copy: RefusedCopy, unsent: DidNotGo): Promise<void>;
};

/** A provider of email: it sends a message made for the person. */
export type EmailProvider = ProviderBase & { send: SendMessage };

/**
 * A provider of texts: it gets a broadcast's texts ready to send, or says they aren't, as a
 * WhatsApp template not approved; sends a test of a
 * written broadcast, with the fields of the person it's for, or nothing
 * where it can't; says our number its texts go from, if it can be had now;
 * sends words of our own, as `of`, for `purpose`, saying with what became
 * of them the provider's code for a refusal; and puts an emoji on a
 * text of theirs, by its ID, or takes ours away with none, where it takes
 * emoji at all. Each send answers undefined where it can't send now,
 * having asked it nothing. Every send is kept in the send log (textSent).
 */
export type TextProvider = ProviderBase & {
  copies(broadcastId: number): Promise<TextCopies | "not-ready">;
  test(broadcast: WrittenBroadcast, values: MailingRecipientValues, to: string): Promise<ChannelResult | undefined>;
  ourNumber(): Promise<string | null>;
  sendWords(to: string, words: string, purpose: Purpose, of: SendOf): Promise<WordsSent | undefined>;
  react: ((to: string, messageId: string, emoji: string, of: SendOf) => Promise<ChannelResult | undefined>) | null;
};

/** What became of words of our own sent as a text, and the provider's code for a refusal. */
export type WordsSent = { result: ChannelResult; code: number | null };

/** What a provider on each channel does. */
type ProviderOn = { email: EmailProvider; text: TextProvider };

/**
 * What each provider does, by its channel's kind: Postmark's broadcast
 * stream, at its pace and with no limit of ours; a staff member's Gmail, up
 * to its daily limit and while it's connected; WhatsApp's Cloud API, from our
 * number, up to Meta's daily limit for it.
 */
export const COPY_PROVIDERS: { [P in Provider]: ProviderOn[(typeof PROVIDERS)[P]["channel"]] } = {
  postmark: {
    sendsHere: async () => true,
    ready: async () => true,
    dailyLimit: async () => null,
    remainingToday: async () => null,
    // Postmark asks for no more than 20,000 an hour on a broadcast stream's first day
    // (https://postmarkapp.com/support/article/can-i-send-bulk-emails). 180ms apart is 333 a minute, 20,000 an hour
    // sending without a break; as the sending runs about 12 minutes in each 15 (RUN_MS in
    // netlify/functions/run-job-background), about 16,000 an hour in all.
    gapMs: 180,
    unsuppress: unsuppressAtPostmark,
    applyRefusal: refusedBy("postmark"),
    send: sendByPostmarkBroadcast,
  },
  gmail: {
    sendsHere: async () => true,
    ready: async (from) => Boolean(await gmailAccount(from)),
    dailyLimit: async () => GMAIL_DAILY_LIMIT,
    remainingToday: gmailLeftToday,
    gapMs: GMAIL_SEND_GAP_MS,
    // A Gmail keeps no list of its own: its bounces are read from the mailbox, and blocked here alone.
    unsuppress: null,
    applyRefusal: refusedBy("gmail"),
    send: sendByGmail,
  },
  whatsapp: {
    sendsHere: async () => Boolean(await whatsAppKeys()),
    ready: async () => Boolean(await textBackend()),
    dailyLimit: async () => (await textBackend())?.number.dailyLimit ?? null,
    remainingToday: async () => textsLeftToday("whatsapp", (await textBackend())?.number.dailyLimit ?? null),
    gapMs: 0,
    // A number not on WhatsApp is kept here (unreachable_numbers), and WhatsApp has no list to lift it from.
    unsuppress: null,
    applyRefusal: refusedBy("whatsapp"),
    copies: (broadcastId) => whatsAppCopies(broadcastId, sendWhatsAppTemplate),
    test: (broadcast, values, to) =>
      whatsAppTest(broadcast, values, to, async () => Boolean(await textBackend()), sendWhatsAppTemplate),
    ourNumber: textSenderNumber,
    sendWords: async (to, words, purpose, of) => {
      const backend = await textBackend();
      if (!backend) return undefined;
      const text = { purpose, from: backend.number.number, to, of };
      const { result, code } = await textSent(text, () => sendText(backend.keys, backend.number.id, to, words));
      return { result, code };
    },
    react: async (to, messageId, emoji, of) => {
      const backend = await textBackend();
      if (!backend) return undefined;
      const text = { purpose: "broadcast-answer", from: backend.number.number, to, of } as const;
      return (await textSent(text, () => sendReaction(backend.keys, backend.number.id, to, messageId, emoji))).result;
    },
  },
};

/** What text provider `provider` does (COPY_PROVIDERS). */
export function textsBy(provider: ProviderOf<"text">): TextProvider {
  return COPY_PROVIDERS[provider] as TextProvider;
}

/**
 * What `provider` does, as the kind its channel has, handed to the one of
 * `each` for that channel: how code that sends an email or a text by
 * whatever provider a broadcast has gets the provider's own send.
 */
export function byProvider<R>(provider: Provider, each: { [C in Channel]: (does: ProviderOn[C]) => R }): R {
  const does = COPY_PROVIDERS[provider];
  switch (channelOf(provider)) {
    case "email":
      return each.email(does as EmailProvider);
    case "text":
      return each.text(does as TextProvider);
  }
}

/** Whether a broadcast by `provider` can be sent on this site at all, for the organisation in hand. */
export function providerSends(provider: Provider): Promise<boolean> {
  return COPY_PROVIDERS[provider].sendsHere();
}

/**
 * What a new broadcast on `channel` goes by for the organisation in hand
 * (firstProvider), if it can be sent by it here; null if not, as for a
 * text where the organisation sends none.
 */
export async function sendingProvider(channel: Channel): Promise<Provider | null> {
  const provider = firstProvider(await currentOrganisation(), channel);
  return provider !== null && (await providerSends(provider)) ? provider : null;
}

/** Whether a broadcast on `channel` can be sent for the organisation in hand (sendingProvider). */
export async function channelSends(channel: Channel): Promise<boolean> {
  return (await sendingProvider(channel)) !== null;
}

/** When a refusal came, for a copy refused at its send. */
export const refusedNow = (id: number, address: string): RefusedCopy => ({
  id,
  address,
  sending: true,
  at: now(),
  ref: `copy-${id}`,
  said: null,
});

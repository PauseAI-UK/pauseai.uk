import { providersCopy, type ProviderWords } from "./providers-copy";
import type { Organisation } from "./organisations";
import { emailSettingsCopy } from "./content/email-settings";

// Who sends a mailing or a broadcast: its provider, which its row says
// (mailings.provider), and what each provider is. Postmark and a Gmail send
// email, WhatsApp texts. What each does, its sending and its blocks, is
// COPY_PROVIDERS (lib/broadcasts/providers.server.ts), by the same names. No
// code anywhere else compares a provider or a channel by its name, but asks
// its entry here (tests/checks/providers.test.ts).

/** What a mailing is sent as, which says how it reads and who has said yes to it: an email or a text. */
export const CHANNELS = ["email", "text"] as const;
export type Channel = (typeof CHANNELS)[number];

/**
 * What each channel is: whether its messages read as a chat, a text's
 * bubbles and their replies under them, with no subject or files, its
 * words a template's; or as mail, an email's.
 */
const CHANNEL_FACTS = {
  email: { chat: false },
  text: { chat: true },
} as const satisfies Record<Channel, { chat: boolean }>;

/** Whether a mailing on `channel` reads as a chat (CHANNEL_FACTS). */
export function isChat(channel: Channel): boolean {
  return CHANNEL_FACTS[channel].chat;
}

/** What a message goes as, kept with its send (sends.went_as). */
export const WENT_AS = ["email", "whatsapp"] as const;
export type WentAs = (typeof WENT_AS)[number];

/** What a provider is. */
type ProviderFacts = {
  channel: Channel;
  /** What each message it sends goes as. */
  sendsAs: WentAs;
  /** Whether it says when a copy arrived, and when it was read. */
  receipts: { delivered: boolean; read: boolean };
  /**
   * Whether a soft bounce of a copy can end: it tries again, and says
   * whether it arrived, so the copy is delayed till it does or its
   * broadcast stops. Where it can't, a delay notice is only history.
   */
  softBounceResolves: boolean;
  /** Whether a copy it took and has said nothing of since (SILENT_MINUTES) is delayed, as it would have said. */
  delayedWhenSilent: boolean;
  /** Where its blocks on an address or number are kept, which stop each later copy to it. */
  blocks: "email_blocks" | "unreachable_numbers";
  /**
   * What replies to its copies arrive by: an email's, the mailbox they're
   * sent to, read through its Gmail; a text's, WhatsApp's webhook.
   */
  repliesVia: "gmail" | "whatsapp";
  /** How its bounces, or a text's failures, arrive: by its webhook, or read from the mailbox it sent from. */
  bouncesBy: "webhook" | "mailbox";
  /** Its words, its name among them. */
  words: ProviderWords;
};

/**
 * Each provider: Postmark's broadcast stream, which says what arrived; a
 * staff member's own Gmail, which says nothing of it, and whose bounces are
 * read from its mailbox; and WhatsApp's Cloud API, from our number.
 */
export const PROVIDERS = {
  postmark: {
    channel: "email",
    sendsAs: "email",
    receipts: { delivered: true, read: false },
    softBounceResolves: true,
    delayedWhenSilent: true,
    blocks: "email_blocks",
    repliesVia: "gmail",
    bouncesBy: "webhook",
    words: providersCopy.postmark,
  },
  gmail: {
    channel: "email",
    sendsAs: "email",
    receipts: { delivered: false, read: false },
    softBounceResolves: false,
    delayedWhenSilent: false,
    blocks: "email_blocks",
    repliesVia: "gmail",
    bouncesBy: "mailbox",
    words: providersCopy.gmail,
  },
  whatsapp: {
    channel: "text",
    sendsAs: "whatsapp",
    receipts: { delivered: true, read: true },
    softBounceResolves: false,
    delayedWhenSilent: false,
    blocks: "unreachable_numbers",
    repliesVia: "whatsapp",
    bouncesBy: "webhook",
    words: providersCopy.whatsapp,
  },
} as const satisfies Record<string, ProviderFacts>;

export type Provider = keyof typeof PROVIDERS;

/** The providers on a channel, as a type: `ProviderOf<"email">` is Postmark or Gmail. */
export type ProviderOf<C extends Channel> = {
  [P in Provider]: (typeof PROVIDERS)[P]["channel"] extends C ? P : never;
}[Provider];

/** Every provider, in PROVIDERS' order. */
export const PROVIDER_NAMES = Object.keys(PROVIDERS) as Provider[];

/** The providers of a channel's mailings, in PROVIDERS' order: those a broadcast's writer offers for an email. */
export function providersOn(channel: Channel): Provider[] {
  return PROVIDER_NAMES.filter((provider) => channelOf(provider) === channel);
}

/** The channel a provider sends on. */
export function channelOf(provider: Provider): Channel {
  return PROVIDERS[provider].channel;
}

/**
 * Whose a bounce or complaint of an email is, by how it came: read from a
 * mailbox, a Gmail's own; or reported by a webhook, Postmark's.
 */
export function bounceProvider(readFromMailbox: boolean): ProviderOf<"email"> {
  const by = readFromMailbox ? "mailbox" : "webhook";
  return providersOn("email").find((provider) => PROVIDERS[provider].bouncesBy === by) as ProviderOf<"email">;
}

/**
 * The providers that send from a mailbox, where what they sent is kept and
 * their bounces are read (bouncesBy): a Gmail.
 */
export const FROM_A_MAILBOX: Provider[] = providersWhere((provider) => provider.bouncesBy === "mailbox");

/**
 * What a new broadcast on each channel is sent by for `organisation`, until
 * its writer chooses another: Postmark for an email, and for a text its
 * text provider, or null where it sends no texts.
 */
export function firstProviders(organisation: Pick<Organisation, "texts">): {
  email: ProviderOf<"email">;
  text: ProviderOf<"text"> | null;
} {
  return { email: "postmark", text: organisation.texts?.provider ?? null };
}

/** What a new broadcast on `channel` is sent by for `organisation` (firstProviders). */
export function firstProvider(organisation: Pick<Organisation, "texts">, channel: Channel): Provider | null {
  return firstProviders(organisation)[channel];
}

/**
 * What a broadcast's writer offers for a text, by its provider: who gets
 * which words, as a second version for those who meet one condition; a
 * picture, or a map, at its top; a card the provider makes of the words'
 * first link, which the writer pictures; buttons under it; and the most
 * characters its words can have.
 */
export type TextFeatures = {
  versions: "one-condition";
  picture: boolean;
  map: boolean;
  linkCard: boolean;
  buttons: boolean;
  mostCharacters: number;
};

/**
 * What each text provider is besides (PROVIDERS): the link that opens a
 * chat with a number by it; the outside service whose keys, on the Keys
 * page, it sends with (lib/keys/keys.ts); the line at each text's foot
 * that says how to stop; how many hours after someone's last message staff
 * can answer it, null for any time; how many days after someone's message
 * an emoji we put on it still goes, null where it takes none; how many
 * months a number it couldn't reach is left before it's tried again; and
 * what its writer offers.
 */
type TextProviderFacts = {
  chatLink(number: string): string;
  keys: string;
  stopLine: string;
  answerHours: number | null;
  reactionDays: number | null;
  unreachableMonths: number;
  writer: TextFeatures;
};

/**
 * Each text provider: WhatsApp, which takes our own words only in the day
 * after someone's message, and an emoji for 30 days; whose words are a
 * template of at most 1,024 characters
 * (https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/components);
 * and which says a number isn't on WhatsApp, which may change, so it's
 * tried again after two months.
 */
export const TEXT_PROVIDERS = {
  whatsapp: {
    chatLink: (number: string) => `https://wa.me/${number.replace(/\D/g, "")}`,
    keys: "whatsapp",
    stopLine: emailSettingsCopy.textFooter,
    answerHours: 24,
    reactionDays: 30,
    unreachableMonths: 2,
    writer: {
      versions: "one-condition",
      picture: true,
      map: true,
      linkCard: true,
      buttons: true,
      mostCharacters: 1024,
    },
  },
} as const satisfies Record<ProviderOf<"text">, TextProviderFacts>;

/** What text provider `provider` is (TEXT_PROVIDERS). */
export function textProvider(provider: ProviderOf<"text">): TextProviderFacts {
  return TEXT_PROVIDERS[provider];
}

/** What a broadcast's writer offers for a text by `provider` (TEXT_PROVIDERS): only a text's writer asks. */
export function writerOffers(provider: Provider): TextFeatures {
  if (!isTextProvider(provider)) throw new Error(`${provider} sends no texts`);
  return TEXT_PROVIDERS[provider].writer;
}

/** The line at the foot of each text by `provider` that says how to stop; none for an email's. */
export function stopLineOf(provider: Provider): string | null {
  return isTextProvider(provider) ? TEXT_PROVIDERS[provider].stopLine : null;
}

/** Whether `provider` sends texts, so has an entry in TEXT_PROVIDERS. */
export function isTextProvider(provider: Provider): provider is ProviderOf<"text"> {
  return channelOf(provider) === "text";
}

/** Whether `value` is a provider of `channel`'s, as a broadcast's writer may choose. */
export function isProviderOn(channel: Channel, value: unknown): value is Provider {
  return typeof value === "string" && (providersOn(channel) as string[]).includes(value);
}

/** The providers for which `fact` holds, as a query asks for them: `m.provider = ANY($1)`, or written in with sqlList. */
export function providersWhere(fact: (facts: ProviderFacts) => boolean): Provider[] {
  return PROVIDER_NAMES.filter((provider) => fact(PROVIDERS[provider]));
}

/** What a message goes as, worked out in SQL from the provider in `column`: `${wentAsOf("m.provider")} AS went_as`. */
export function wentAsOf(column: string): string {
  return `CASE ${column} ${PROVIDER_NAMES.map((provider) => `WHEN '${provider}' THEN '${PROVIDERS[provider].sendsAs}'`).join(" ")} END`;
}

/** Providers as an SQL list, for a statement written once: `m.provider IN (${sqlList(...)})`. */
export function sqlList(providers: Provider[]): string {
  return providers.map((provider) => `'${provider}'`).join(", ");
}

/**
 * The SQL that says, for a mailing `m`, whether it's on `channel`: written
 * here, so no query names a channel.
 */
export function onChannel(mailing: string, channel: Channel): string {
  return `${mailing}.channel = '${channel}'`;
}

/** One of `each`, by `channel`: what differs by channel, each written beside the other, so a new one is a type error. */
export function byChannel<T>(channel: Channel, each: Record<Channel, T>): T {
  return each[channel];
}

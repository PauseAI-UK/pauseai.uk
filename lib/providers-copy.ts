// Each provider's words (PROVIDERS, lib/providers.ts), which broadcasts' and
// mailings' pages, their emails to staff and their problems say.

/** What a provider's words say. */
export type ProviderWords = {
  /** Its name, as staff know it, in a page's words and in a problem's. */
  name: string;
  /** Why a broadcast it sends stopped before everyone got it, having reached its finish. */
  stopped: string;
  /** On a broadcast sending that it can send no more of today, under the bar; none where it has no daily limit. */
  atDailyLimit: string | null;
  /** Why nothing of a broadcast it sends from `from` can go now, on its page and its writer's. */
  unready: (from: string) => string;
  /** Under a broadcast's Send test: how its test copy goes from `from`, its address or number. */
  testVia: (from: string) => string;
};

export const providersCopy = {
  postmark: {
    name: "Postmark",
    stopped: "⁂ It stopped trying before everyone got it, as Postmark kept saying it couldn't send them for now.",
    atDailyLimit: null,
    unready: () => "⁂ Postmark can't send just now. It will carry on by itself once it can.",
    testVia: (from: string) => `Sends from ${from} via Postmark.`,
  },
  gmail: {
    name: "Gmail",
    stopped: "It stopped trying before everyone got it, as Gmail rate limits what we can send.",
    atDailyLimit: "Gmail has reached today's limit. The rest will be sent tomorrow.",
    unready: (from: string) => `${from}'s Gmail isn't connected. Log in as ${from} to connect it.`,
    testVia: (from: string) => `Sends from ${from}'s Gmail, so copies also show in Sent.`,
  },
  whatsapp: {
    name: "WhatsApp",
    // Held back by our WhatsApp number's daily limit, or by WhatsApp.
    stopped:
      "It stopped trying before everyone got it. Our WhatsApp number can only send so many a day, and WhatsApp holds back texts to people who've had a lot of marketing.",
    atDailyLimit: "Our WhatsApp number has reached today's limit. The rest will be sent tomorrow.",
    unready: () => "⁂ WhatsApp isn't set up to send texts here, so nothing is going.",
    testVia: (from: string) => `Sends from ${from} via WhatsApp.`,
  },
} satisfies Record<string, ProviderWords>;

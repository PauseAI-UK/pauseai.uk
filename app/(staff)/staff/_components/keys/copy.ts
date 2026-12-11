// The Keys page's words (/staff/admin/keys): each outside service an
// organisation's keys are for, where its key comes from, and whether it works.
import type { KeyService } from "@/lib/organisation-keys";
import type { FailureKind } from "@/lib/server/outside-services/outside-failure.server";

export const keysCopy = {
  title: "⁂ Keys",
  intro:
    "⁂ The keys this organisation's pages use to reach other services. A key pasted here is kept encrypted, and can be replaced but never shown again.",
  /** Each service's name, as its card's title, and what its key is for. */
  services: {
    luma: {
      name: "⁂ Luma",
      for: "⁂ Reads the Luma calendar, and adds people who sign up on the site to its events.",
    },
    "luma-webhook": {
      name: "⁂ Luma's webhook",
      for: "⁂ Checks that what Luma sends about the calendar's subscribers comes from Luma.",
    },
  } satisfies Record<KeyService, { name: string; for: string }>,
  /** Where the key comes from. */
  source: {
    pasted: (who: string, when: string) => `⁂ Pasted by ${who}, ${when}`,
    environment: (variable: string) => `⁂ From Netlify's ${variable}, until one is pasted here`,
    none: "⁂ No key yet",
  },
  /** Whether it works, by asking the service something harmless with it. */
  works: (said: string) => `⁂ Works, for the calendar ${said}`,
  fails: {
    unauthorised: "⁂ Luma refuses this key",
    "rate-limited": "⁂ Luma is too busy to say whether it works. Try again in a minute",
    other: "⁂ Luma couldn't be reached to check it",
  } satisfies Record<Extract<FailureKind, "unauthorised" | "rate-limited"> | "other", string>,
  paste: {
    label: "⁂ Paste a new key",
    replace: "⁂ Paste a key to replace it",
    save: "⁂ Save",
  },
  refused: { blank: "⁂ Paste a key first." },
};

// The Keys page's words (/staff/admin/keys): each outside service an
// organisation keeps keys to, each key, where it comes from, and whether
// the service takes it.
import type { KeyService, OutsideService } from "@/lib/organisation-keys";
import type { FailureKind } from "@/lib/server/outside-services/outside-failure.server";

export const keysCopy = {
  title: "⁂ Keys",
  intro: "⁂ Keys to the services the site works with, kept encrypted",
  /** Each outside service's name, as its card's title. */
  outside: { luma: "Luma" } satisfies Record<OutsideService, string>,
  /** What the site uses its keys for, under its card's title, around a link to the job that uses them. */
  usedBy: {
    luma: {
      before: "⁂ Used by the ",
      job: "Luma import",
      after: ", and to add people who sign up on the site to its events.",
    },
  } satisfies Record<OutsideService, { before: string; job: string; after: string }>,
  /** How the service stands, in the strip at the top of its card, by what asking it with its main key came to. */
  stands: {
    // Before and after the calendar's name, a link to its page on Luma.
    works: { before: "Connected to the calendar ", after: "" },
    none: "⁂ No key yet, so the site can't reach Luma",
    unauthorised: "⁂ Luma refuses this key",
    "rate-limited": "⁂ Luma is too busy to say whether the key works. Try again in a minute",
    other: "⁂ Luma couldn't be reached to check the key",
  } satisfies Record<Extract<FailureKind, "unauthorised" | "rate-limited"> | "works" | "none" | "other", unknown>,
  /** Each key's name, as its row's. */
  keys: { luma: "API key", "luma-webhook": "Webhook secret" } satisfies Record<KeyService, string>,
  /** Where a key comes from, under its name. */
  source: {
    pasted: (who: string, when: string) => `Pasted by ${who}, ${when}`,
    environment: (variable: string) => `⁂ From Netlify's ${variable}, until one is pasted here`,
    none: "⁂ No key yet",
  },
  paste: {
    /** The button that opens the box, for a key there's none of, and one there is. */
    paste: "Set key",
    replace: "Replace key",
    label: "Paste the key",
    save: "Save",
  },
  refused: { blank: "⁂ Paste a key first." },
};

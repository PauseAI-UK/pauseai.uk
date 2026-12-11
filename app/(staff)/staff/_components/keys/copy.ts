// The Keys page's words (/staff/admin/keys): each outside service an
// organisation keeps keys to, each key, where it comes from, and whether
// the service takes it.
import type { KeyService, OutsideService } from "@/lib/keys/keys";
import type { FailureKind } from "@/lib/server/outside-services/outside-failure.server";

export const keysCopy = {
  title: "Keys",
  intro: "Keys for the services the site connects to",
  /** Each outside service's name, as its card's title. */
  outside: { luma: "Luma" } satisfies Record<OutsideService, string>,
  /**
   * How to get each key, in the bubble the "i" beside its name opens: where
   * to go on Luma, then what to do there. Where to go links the calendar's
   * manage page, which a key that works says; with none, the calendars Luma
   * lists.
   */
  help: {
    open: { before: "⁂ On Luma, open the calendar's ", link: "manage page", after: ", then Settings, then Developer." },
    find: {
      before: "On Luma, open ",
      link: "your calendars",
      after: ", choose this organisation's, then Settings, then Developer.",
    },
    keys: {
      luma: { name: "⁂ How to get Luma's API key", step: "⁂ Under API keys, add a key, and set it here." },
      "luma-webhook": {
        name: "⁂ How to get Luma's webhook secret",
        step: "Under Webhooks, add one for this address, sending Calendar Person Subscribed and Calendar Person Unsubscribed. Set its secret here.",
      },
    } satisfies Record<KeyService, { name: string; step: string }>,
    copy: "Copy",
    copied: "⁂ Copied",
    close: "⁂ Close",
  },
  /** What the site uses its keys for, under its card's title, around a link to the job that uses them. */
  usedBy: {
    luma: {
      before: "Used by the ",
      job: "Luma import",
      after: ", and to add people who sign up on the site to events.",
    },
  } satisfies Record<OutsideService, { before: string; job: string; after: string }>,
  /** How the service stands, in the strip at the top of its card, by what asking it with its main key came to. */
  stands: {
    // Before and after the calendar's name, a link to its page on Luma.
    works: { before: "Connected to the calendar ", after: "" },
    none: "No key yet, so can't reach Luma",
    unauthorised: "Luma refuses this key",
    "rate-limited": "Luma is too busy to say whether the key works. Try again in a minute",
    other: "Luma couldn't be reached to check the key",
  } satisfies Record<Extract<FailureKind, "unauthorised" | "rate-limited"> | "works" | "none" | "other", unknown>,
  /** Each key's name, as its row's. */
  keys: { luma: "API key", "luma-webhook": "Webhook secret" } satisfies Record<KeyService, string>,
  /** Where a key comes from, under its name. */
  source: {
    pasted: (who: string, when: string) => `Pasted by ${who}, ${when}`,
    environment: (variable: string) => `From Netlify's ${variable}, until one is pasted here`,
    none: "No key yet",
  },
  paste: {
    /** The button that opens the box, for a key there's none of, and one there is. */
    paste: "Set key",
    replace: "Replace key",
    label: "Paste the key",
    save: "Save",
  },
  refused: { blank: "Paste a key first." },
};

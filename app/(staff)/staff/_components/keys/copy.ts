// The Keys page's words (/staff/admin/keys): each outside service an
// organisation keeps keys to, each key, where it comes from, whether the
// service takes it, and how the service is set up on its side.
import type { KeyService, OutsideWithKeys } from "@/lib/keys/keys";
import type { SetupCheck, SetupProblem } from "@/lib/keys/checks.server";
import type { FailureKind } from "@/lib/server/outside-services/outside-failure.server";

/** How a service stands, in the strip at the top of its card, by what asking it with its main key came to. */
type Stands = Record<Extract<FailureKind, "unauthorised" | "rate-limited"> | "none" | "other", string> & {
  /** Before and after what the service named, a link to its page there. */
  works: { before: string; after: string };
};

/**
 * An outside service's card: its name, as its title; what the site uses
 * its keys for, under the title, around a link to the job that does where
 * one does (`job`); where to go on the service to get its keys, in the
 * bubble the "i" beside a key's name opens, around a link there; and how
 * it stands.
 */
type OutsideWords = {
  name: string;
  usedBy: { before: string; job: string; after: string };
  find: { before: string; link: string; after: string };
  stands: Stands;
};

export const keysCopy = {
  title: "Keys",
  intro: "Keys for the services the site connects to",
  outside: {
    luma: {
      name: "Luma",
      usedBy: {
        before: "Used by the ",
        job: "Luma import",
        after: ", and to add people who sign up on the site to events.",
      },
      find: {
        before: "On Luma, open ",
        link: "your calendars",
        after: ", choose this organisation's, then Settings, then Developer.",
      },
      stands: {
        // Before and after the calendar's name, a link to its page on Luma.
        works: { before: "Connected to the calendar ", after: "" },
        none: "No key yet, so can't reach Luma",
        unauthorised: "Luma refuses this key",
        "rate-limited": "Luma is too busy to say whether the key works. Try again in a minute",
        other: "Luma couldn't be reached to check the key",
      },
    },
    postmark: {
      name: "Postmark",
      // Postmark sends every email, so no one job uses it: `job` is empty, and there's no link.
      usedBy: {
        before: "⁂ Used to send every email from this organisation, broadcasts and staff alerts",
        job: "",
        after: ".",
      },
      find: {
        before: "⁂ On Postmark, open ",
        link: "your servers",
        after: ", and choose this organisation's.",
      },
      stands: {
        works: { before: "⁂ Connected to the server ", after: "" },
        none: "⁂ No server token yet, so nothing can be emailed",
        unauthorised: "⁂ Postmark refuses this token",
        "rate-limited": "⁂ Postmark is too busy to say whether the token works. Try again in a minute",
        other: "⁂ Postmark couldn't be reached to check the token",
      },
    },
  } satisfies Record<OutsideWithKeys, OutsideWords>,
  /**
   * How to get each key, in the bubble the "i" beside its name opens, after
   * where to go on its service: what to do there.
   */
  help: {
    keys: {
      luma: { name: "How to get Luma's API key", step: "Under API keys, add a key, and set it here." },
      "luma-webhook": {
        name: "How to get Luma's webhook secret",
        step: "Under Webhooks, add one for this address, sending Calendar Person Subscribed and Calendar Person Unsubscribed. Set its secret here.",
      },
      postmark: {
        name: "⁂ How to get Postmark's server token",
        step: "⁂ Under API Tokens, copy the Server API token, and set it here.",
      },
      "postmark-webhook": {
        name: "⁂ How to set up Postmark's webhooks",
        step: "⁂ In the outbound stream and the broadcast stream, under Webhooks, add one for this address. Tick Bounce and Spam Complaint on both, and Delivery on broadcast as well.",
      },
    } satisfies Record<KeyService, { name: string; step: string }>,
    copy: "Copy",
    copied: "Copied",
    close: "Close",
  },
  /** Each key's name, as its row's. */
  keys: {
    luma: "API key",
    "luma-webhook": "Webhook secret",
    postmark: "⁂ Server token",
    "postmark-webhook": "⁂ Webhook password",
  } satisfies Record<KeyService, string>,
  /** Where a key comes from, under its name. */
  source: {
    pasted: (who: string, when: string) => `Pasted by ${who}, ${when}`,
    made: (who: string, when: string) => `⁂ Made by the site when ${who} opened this page, ${when}`,
    environment: (variable: string) => `From Netlify's ${variable}, until one is pasted here`,
    none: "No key yet",
  },
  /**
   * How each part of a service's setup on its side stands, a line each
   * under how it stands: as the site needs it, or what's wrong.
   */
  setup: {
    lines: {
      outbound: { ok: "⁂ The outbound stream is there", none: "⁂ There's no stream called outbound" },
      broadcast: { ok: "⁂ The broadcast stream is there", none: "⁂ There's no broadcast stream called broadcast" },
      unsubscribes: {
        ok: "⁂ The broadcast stream leaves unsubscribing to the site",
        none: "⁂ There's no broadcast stream to leave unsubscribing to the site",
        "not-custom": "⁂ The broadcast stream handles unsubscribing itself. Set its unsubscribe handling to Custom",
      },
      "outbound-webhook": {
        ok: "⁂ The outbound stream's webhook sends to this site",
        none: "⁂ The outbound stream has no webhook to this site's address",
        password: "⁂ The outbound stream's webhook has another password. Paste the address again",
        // Before the records it doesn't send, in a list.
        records: "⁂ The outbound stream's webhook doesn't send",
      },
      "broadcast-webhook": {
        ok: "⁂ The broadcast stream's webhook sends to this site",
        none: "⁂ The broadcast stream has no webhook to this site's address",
        password: "⁂ The broadcast stream's webhook has another password. Paste the address again",
        records: "⁂ The broadcast stream's webhook doesn't send",
      },
    } satisfies { [Check in SetupCheck]: Record<"ok" | SetupProblem<Check>, string> },
    /** The records a webhook doesn't send, as Postmark's settings name them, in a list: "Delivery and Bounce". */
    records: { Bounce: "Bounce", SpamComplaint: "Spam Complaint", Delivery: "Delivery" } satisfies Record<
      string,
      string
    >,
    and: "and",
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

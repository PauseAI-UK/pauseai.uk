// The Keys page's words (/staff/admin/keys): each outside service an
// organisation keeps keys to, each key, where it comes from, whether the
// service takes it, and how the service is set up on its side.
import type { KeyService, OutsideWithKeys } from "@/lib/keys/keys";
import type { SetupCheck, SetupProblem } from "@/lib/keys/checks.server";
import type { FailureKind } from "@/lib/server/outside-services/outside-failure.server";

/** How a service stands, in the strip at the top of its card, by what asking it with its main key came to. */
type Stands = Record<
  Extract<FailureKind, "unauthorised" | "rate-limited" | "unreadable"> | "none" | "other",
  string
> & {
  /** Before and after what the service named, a link to its page there. */
  works: { before: string; after: string };
};

/**
 * An outside service's card: its name, as its title; what the site uses
 * its keys for, under the title, around a link to the job that does where
 * one does (`job`); where to go on the service to get its keys, in the
 * bubble the "i" beside a key's name opens, around a link there; how it
 * stands; and, where every part of its setup is as the site needs it, that
 * it's set up, after what the service named, in place of `stands.works.after`.
 */
type OutsideWords = {
  name: string;
  usedBy: { before: string; job: string; after: string };
  find: { before: string; link: string; after: string };
  stands: Stands;
  allSet: string;
};

export const keysCopy = {
  title: "Keys",
  intro: "Keys for the services the site connects to",
  outside: {
    luma: {
      name: "Luma",
      usedBy: {
        before: "Imports our events, their guests and our calendar's subscribers in the ",
        job: "Luma import",
        after: ", and registers people who sign up on the site for events.",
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
        unreadable: "⁂ Luma's answer wasn't one the site can read, so there's no telling whether the key works",
        other: "Luma couldn't be reached to check the key",
      },
      allSet: ", and its webhook is set up",
    },
    postmark: {
      name: "Postmark",
      // Postmark sends every email, so no one job uses it: `job` is empty, and there's no link.
      usedBy: {
        before: "Sends our bulk and transactional emails",
        job: "",
        after: ".",
      },
      find: {
        before: "On Postmark, open ",
        link: "your servers",
        after: ", and choose this organisation's.",
      },
      stands: {
        works: { before: "Connected to the server ", after: "" },
        none: "No Server API token yet, so nothing can be emailed",
        unauthorised: "Postmark refused this token",
        "rate-limited": "Postmark is too busy to say whether the token works. Try again in a minute",
        unreadable: "⁂ Postmark's answer wasn't one the site can read, so there's no telling whether the token works",
        other: "Postmark couldn't be reached to check the token",
      },
      allSet: ", and its streams and webhooks are set up",
    },
  } satisfies Record<OutsideWithKeys, OutsideWords>,
  /**
   * How to get each key, in the bubble the "i" beside its name opens, after
   * where to go on its service: what to do there, a step each. What the
   * service's screen says is in **bold**, and what to type in `backticks`
   * (components/ui/Marked.tsx).
   */
  help: {
    keys: {
      luma: { name: "How to get Luma's API key", steps: ["Under **API keys**, add a key, and set it here."] },
      "luma-webhook": {
        name: "How Luma's webhook is set up",
        steps: ["Under **Webhooks** you'll be able to see the webhook that **Set up webhook** made."],
      },
      postmark: {
        name: "How to get Postmark's Server API token",
        steps: ["Under **API Tokens**, copy the **Server API token**, and set it here."],
      },
      "postmark-webhook": {
        name: "How to set up Postmark's webhooks",
        steps: [
          "Open the transactional stream, then **Webhooks**, and add a webhook with the copied URL.",
          "Under **Basic auth credentials**, give `postmark` as the username, then the copied password.",
          "Tick **Bounce** and **Spam Complaint**, and save it.",
          "Do the same in the broadcast stream, ticking **Delivery** as well.",
        ],
      },
    } satisfies Record<KeyService, { name: string; steps: readonly [string, ...string[]] }>,
    // On a webhook's key's row, beside its other button: the address the webhook sends to.
    copyAddress: "Copy webhook URL",
    // In place of Set key, on the row of a key the site made, to give the service.
    copyPassword: "Copy password",
    // In place of Set key, on the row of a key the service gives, where its webhook isn't set up: the site sets it up.
    setUp: "Set up webhook",
    copied: "Copied",
    // In place of a copy button's label for a few seconds, where the browser wouldn't copy.
    failed: "Couldn’t copy",
    close: "Close",
  },
  /** Each key's name, as its row's. */
  keys: {
    luma: "API key",
    "luma-webhook": "Webhook secret",
    postmark: "Server API token",
    "postmark-webhook": "Webhook password",
  } satisfies Record<KeyService, string>,
  /** Where a key comes from, under its name. */
  source: {
    pasted: (who: string, when: string) => `Pasted by ${who}, ${when}`,
    made: (who: string, when: string) => `Made by the site when ${who} opened this page, ${when}`,
    given: (who: string, when: string) => `Set up by ${who}, ${when}`,
    // Where it's read from the environment, as on a developer's machine.
    environment: (variable: string) => `From the environment variable ${variable}`,
    none: "No key yet",
  },
  /**
   * How each part of a service's setup on its side stands, a line each
   * under how it stands: as the site needs it, or what's wrong.
   */
  setup: {
    lines: {
      "luma-webhook": {
        none: "The calendar has no webhook to this site yet",
        secret: "Webhook not set up correctly with signing secret",
        paused: "The calendar's webhook is paused. Turn it back on under **Webhooks**",
        // Before the types it doesn't send, in a list.
        records: "On the calendar's webhook, tick",
      },
      outbound: {
        none: "No transactional stream with the ID `outbound`. Every Postmark server has one, so check the token is this organisation's",
      },
      broadcast: {
        none: "No broadcast stream with the ID `broadcast`. Add one under **Message Streams**, with that ID",
      },
      unsubscribes: {
        none: "Unsubscribes can't be checked till there's a broadcast stream",
        "not-custom":
          "Postmark is still handling broadcast stream unsubscribes. In the stream's settings, choose **Manage unsubscribes on your own**",
      },
      "outbound-webhook": {
        none: "The transactional stream has no webhook to this site yet",
        password: "The transactional stream's webhook has the wrong password. Give it the copied password again",
        // Before the records it doesn't send, in a list.
        records: "On the transactional stream's webhook, tick",
      },
      "broadcast-webhook": {
        none: "The broadcast stream has no webhook to this site yet",
        password: "The broadcast stream's webhook has the wrong password. Give it the copied password again",
        records: "On the broadcast stream's webhook, tick",
      },
    } satisfies { [Check in SetupCheck]: Record<SetupProblem<Check>, string> },
    /** The records a webhook doesn't send, as the service's settings name them, in a list: "Delivery and Bounce". */
    records: {
      "calendar.person.subscribed": "Calendar Person Subscribed",
      "calendar.person.unsubscribed": "Calendar Person Unsubscribed",
      Bounce: "Bounce",
      SpamComplaint: "Spam Complaint",
      Delivery: "Delivery",
    } satisfies Record<string, string>,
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

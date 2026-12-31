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
  /** With what the service named, a link to its page there. */
  works: string;
  /** The same, where every part of its setup is as the site needs it. */
  allSet: string;
};

/**
 * An outside service's card: its name, as its title; what the site uses
 * its keys for, under the title, with the job that does linked where one
 * does (`job`); and how it stands.
 */
type OutsideWords = {
  name: string;
  usedBy: string;
  stands: Stands;
};

/** Where Luma's keys are, both of them. */
const LUMA_FOUND = "On Luma, open [your calendars](list), choose this organisation's, then Settings, then Developer.";

/** Where Postmark's keys are, both of them. */
const POSTMARK_FOUND = "On Postmark, open [your servers](list), and choose this organisation's.";

export const keysCopy = {
  title: "Keys",
  intro: "Keys for the services the site connects to",
  outside: {
    luma: {
      name: "Luma",
      usedBy:
        "Imports our events, their guests and our calendar's subscribers in the [Luma import](job), and registers people who sign up on the site for events.",
      stands: {
        works: "Connected to the calendar {named}",
        allSet: "Connected to the calendar {named}, and its webhook is set up",
        none: "No key yet, so can't reach Luma",
        unauthorised: "Luma refuses this key",
        "rate-limited": "Luma is too busy to say whether the key works. Try again in a minute",
        unreadable: "Luma answered, but the site couldn't understand the response",
        other: "Luma couldn't be reached to check the key",
      },
    },
    postmark: {
      name: "Postmark",
      // Postmark sends every email, so no one job uses it, and there's no link.
      usedBy: "Sends our bulk and transactional emails.",
      stands: {
        works: "Connected to the server {named}",
        allSet: "Connected to the server {named}, and its streams and webhooks are set up",
        none: "No Server API token yet, so nothing can be emailed",
        unauthorised: "Postmark refused this token",
        "rate-limited": "Postmark is too busy to say whether the token works. Try again in a minute",
        unreadable: "Postmark answered, but the site couldn't understand the response",
        other: "Postmark couldn't be reached to check the token",
      },
    },
    whatsapp: {
      name: "WhatsApp",
      // WhatsApp sends every text, so no one job uses it, and there's no link.
      usedBy: "Sends our text broadcasts and waiting room messages.",
      stands: {
        works: "Connected to the number {named}",
        // Never shown, as nothing is set up on WhatsApp's side for the site to check.
        allSet: "Connected to the number {named}",
        none: "⁂ No access token yet, so nothing can be texted",
        unauthorised: "⁂ WhatsApp refuses this token, or the account ID is missing or wrong",
        "rate-limited": "⁂ WhatsApp is too busy to say whether the token works. Try again in a minute",
        unreadable: "⁂ WhatsApp answered, but the site couldn't understand the response",
        other: "⁂ WhatsApp couldn't be reached to check the token",
      },
    },
  } satisfies Record<OutsideWithKeys, OutsideWords>,
  /**
   * How to get each key, in the bubble the "i" beside its name opens: where
   * to go on its service, with a link there (`list`), then what to do there,
   * a step each. What the
   * service's screen says is in **bold**, and what to type in `backticks`
   * (components/ui/Marked.tsx).
   */
  help: {
    keys: {
      luma: {
        name: "How to get Luma's API key",
        find: LUMA_FOUND,
        steps: ["Under **API keys**, add a key, and set it here."],
      },
      "luma-webhook": {
        name: "How Luma's webhook is set up",
        find: LUMA_FOUND,
        steps: ["Under **Webhooks** you'll be able to see the webhook that **Set up webhook** made."],
      },
      postmark: {
        name: "How to get Postmark's Server API token",
        find: POSTMARK_FOUND,
        steps: ["Under **API Tokens**, copy the **Server API token**, and set it here."],
      },
      "postmark-webhook": {
        name: "How to set up Postmark's webhooks",
        find: POSTMARK_FOUND,
        steps: [
          "Open the transactional stream, then **Webhooks**, and add a webhook with the copied URL.",
          "Under **Basic auth credentials**, give `postmark` as the username, then the copied password.",
          "Tick **Bounce** and **Spam Complaint**, and save it.",
          "Do the same in the broadcast stream, ticking **Delivery** as well.",
        ],
      },
      whatsapp: {
        name: "⁂ How to get WhatsApp's access token",
        find: "On Meta, open [Business settings](list), and choose this organisation's business portfolio.",
        steps: [
          "Under **Users**, open **System users**, and choose this organisation's.",
          "⁂ Make sure its **Assigned assets** include the app, with **Manage app**, and both this organisation's WhatsApp account and its Messaging account.",
          "⁂ Press **Generate token**, choose the app, set the expiry to **Never**, tick **business_management**, **whatsapp_business_management** and **whatsapp_business_messaging**, and set the token here. Meta shows a token only once.",
        ],
      },
      "whatsapp-account": {
        name: "⁂ How to get WhatsApp's account ID",
        find: "⁂ On Meta for Developers, open [your apps](list), and choose this organisation's.",
        steps: [
          "⁂ Open **Use cases**, and press **Customize** beside WhatsApp's.",
          "⁂ Open **API Setup**, and set the **Messaging account ID** it shows here. Older dashboards call it the **WhatsApp Business Account ID**.",
        ],
      },
    } satisfies Record<KeyService, { name: string; find: string; steps: readonly [string, ...string[]] }>,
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
    whatsapp: "Access token",
    "whatsapp-account": "Account ID",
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

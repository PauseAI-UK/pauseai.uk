// The staff pages' words for notifications: what each kind is, the strips at
// the top of a page, and watching something. A notification's own words are
// the feature's that opens it, and its email's subject and foot are the
// email feature's (lib/email/copy.ts).
import type { NotificationKindName } from "@/lib/notifications/kinds";

export const notificationsCopy = {
  // Each kind of notification in a few words, listed under its part of the site in the "i" beside the part's name
  // on Your account. A disconnected Gmail is always its owner's, in no part, so it isn't listed.
  kinds: {
    "address-blocked": "An email to a politician bounced, and their address was blocked",
    "mailing-replies": "A politician's reply to a mailing needs checking",
    "campaign-replies": "An MP's reply to a supporter's letter needs checking",
    "broadcast-replies": "A reply to a broadcast needs checking",
    "letters-not-understood": "An email in the letters inbox didn't match any letter",
    "event-untagged": "The site couldn't tell how to tag a new event on Luma",
    "conference-waiting": "Someone is waiting for a place at a conference's event",
    "template-submitted": "A template was sent to WhatsApp for approval",
    "template-approved": "WhatsApp approved a template",
    "template-rejected": "WhatsApp rejected a template",
    "template-stopped": "WhatsApp paused a template, stopping any broadcasts that use it",
    "template-quality": "WhatsApp warned that a template's quality was low",
    "broadcast-waiting": "A broadcast didn't go out when it was due",
    "broadcast-gave-up": "A broadcast stopped before reaching everyone",
    "whatsapp-alert": "WhatsApp sent a warning about our number or account",
    "unmatched-mail": "An email in a shared inbox didn't match any politician",
    "error-seen": "An error happened on the site",
    "waiting-room": "Someone joined the waiting room, and needs approving",
    "press-finds": "The nightly press search found new coverage",
    "import-held": "An import of politicians changed too many at once, and needs approving",
    "job-failed": "A scheduled job failed",
    "job-problems": "A scheduled job's latest run had new problems",
    "inbox-disconnected": "Google disconnected the letters or policy inbox from the site",
  } satisfies Record<Exclude<NotificationKindName, "gmail-disconnected">, string>,
  // The Watch button at the top of a broadcast's, mailing's or campaign's page, and the bubble it opens.
  watching: {
    // At a page's top right, quietly, after an eye: how many are watching, whether or not you are.
    youWatch: (count: number) => `Watching (${count})`,
    // Its name for a screen reader, which the number alone wouldn't say.
    name: (watching: boolean, count: number) =>
      watching ? `You and ${count - 1} more are watching this` : `${count} watching this. Watch it`,
    // Over the list of who's watching.
    heading: "Notifications about it go to",
    nobody: "Nobody's watching it.",
    // Why each started, after their address.
    why: {
      created: "made it",
      submitted: "sent template for approval",
      scheduled: "scheduled it",
      answered: "answered a reply",
      published: "published its letter",
      decided: "decided someone's place",
      "pressed watch": "pressed Watch",
    },
    start: "Watch",
    stop: "Stop watching",
    refusals: { gone: "It's been deleted since this page loaded." },
  },
  // The strips at the top of a page of what waits there for someone (NotificationStrips).
  strips: {
    // The list's name, for a screen reader.
    label: "Waiting for you or anyone",
    dismiss: "Dismiss",
    // Others' strips, folded under a plain strip of their own: after its pill of how many, whose they are, "More" after
    // yours; its button, Show, opens them, and Hide folds them.
    others: {
      summary: (more: boolean, whose: string[]) => `${more ? "More for" : "For"} ${whose.join(", ")}`,
      show: "Show",
      hide: "Hide",
      // Their list's name, for a screen reader.
      label: "Waiting for others",
    },
    // The pill before its title: how many things it counts, in the sidebar count's colour. Hovering over it or
    // pressing it opens a bubble of who it's for, each with why, as the Watch button's does.
    whose: {
      // The pill of one that's yours: how many, and that they're yours.
      yours: (count: number) => `${count} for you`,
      // The pill's name for a screen reader, which the number alone wouldn't say.
      name: (count: number, yours: boolean) => `${count} waiting${yours ? " for you" : ""}. Who it's for`,
      // In place of the list, for one about nothing anyone watches.
      anyone: "Nobody watches this, so it's for anyone.",
      // Why it's someone's, for their own Gmail disconnected.
      ownGmail: "their Gmail",
      // Why it's someone's, as they're notified about all of its part.
      dealsWith: (part: string) => `notified about all ${part}`,
    },
    refusals: { gone: "Someone has dealt with this since the page loaded." },
  },
};

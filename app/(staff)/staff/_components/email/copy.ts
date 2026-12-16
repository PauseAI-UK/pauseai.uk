// Every word of the sending layer that only the staff pages show, with those
// the server uses too (lib/email/copy.ts).
import { emailCopy as wordsTheServerUses } from "@/lib/email/copy";
import type { NotificationKindName } from "@/lib/email/notification-kinds";
import type { GmailConnectOutcome } from "@/lib/email/gmail-connect";

export const emailCopy = {
  ...wordsTheServerUses,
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
  notificationStrips: {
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
  // Why unblocking an address wasn't done, by the server's reason.
  unblockRefused: {
    // Under the field that asks why, when it holds nothing but spaces.
    blank: "Say why it should be unblocked.",
  },
  // Connecting a staff member's Gmail, on their own page and in a mailing's Sent from.
  gmail: {
    title: "Let staff send mailings from your Gmail",
    // The heading once it's connected.
    connectedTitle: "Staff can send mailings from your Gmail",
    // The same two, logged in as the letters inbox, which sends supporters' letters to MPs and nothing else.
    lettersInboxTitle: "Send supporters' letters to MPs from this Gmail",
    lettersInboxConnectedTitle: "Supporters' letters to MPs go from this Gmail",
    // What connecting it means, said before it goes to Google: a line, then a bullet each.
    intro: "Usually this is a shared account rather than a person's own: log in here as it, then connect it.",
    explain: [
      "Mailings can go from its address, are kept in its Sent mail, and replies come back to it.",
      "The site reads only those replies and bounces, and never deletes or changes anything.",
    ],
    limit: (limit: string) => `At most ${limit} a day, leaving room for the account's other email.`,
    // The same, logged in as the letters inbox, which sends supporters' letters to MPs and nothing else.
    lettersInboxExplain: [
      "Supporters' letters to MPs go from proxy addresses on it, and the MPs' replies come back to it, to be relayed to the supporters, and their answers back.",
      "The site reads all of its mail, labels and archives what it has handled, and moves an erased supporter's mail to Trash.",
    ],
    lettersInboxLimit: (limit: string) =>
      `At most ${limit} a day, letters, copies and relays together, under Google's 2,000.`,
    connect: "Connect Gmail",
    disconnect: "Disconnect Gmail",
    connected: (when: string) => `Connected ${when}.`,
    notConnected: "Your Gmail isn't connected.",
    sentToday: (sent: number, limit: string) => `${sent} of today's ${limit} emails sent.`,
    // After coming back from Google, or disconnecting. Another account than theirs has words of its own
    // (otherAccount).
    outcomes: {
      connected: "Your Gmail is connected. All staff will be able to send mailings from it now.",
      // The same, for the letters inbox, which sends supporters' letters and nothing else.
      connectedLettersInbox:
        "The letters inbox is connected. Supporters' letters to MPs go from it now, and replies are relayed through it every 5 minutes.",
      refused: "Gmail wasn't connected, as you didn't allow it.",
      failed: "Gmail couldn't be connected. Try again.",
      disconnected: "Your Gmail is disconnected.",
    } satisfies Record<
      Exclude<GmailConnectOutcome, "other-account"> | "connectedLettersInbox" | "disconnected",
      string
    >,
    // Back from Google having chosen an account other than the one logged in here, `me`, on the staff pages of the
    // organisation `name`.
    otherAccount: (me: string, name: string) =>
      `That Google account does not have the same email ${me} as your ${name} staff account. Either pick a different Google account, or log in here with the same email.`,
    // What's kept from it: in a mailbox that keeps every thread with politicians, around a link to the one-off
    // emails, which says their title.
    kept: { before: "All threads with politicians in this specific mailbox are kept, and show under", after: "." },
    oneOffEmails: "One-off emails",
    // In any other mailbox, around a link to the mailings.
    notKept: { before: "Replies to threads sent like this will be kept, and show under", after: "." },
    // In hello@'s, which sends the broadcasts too, around links to the mailings and the broadcasts.
    notKeptBroadcasts: {
      before: "Replies to mailings and broadcasts sent from here are kept, and show under",
      and: "and",
      after: ".",
    },
    // In hello@'s at an organisation with no mailings, around a link to the broadcasts.
    notKeptBroadcastsAlone: { before: "⁂ Replies to broadcasts sent from here are kept, and show under", after: "." },
  },
};

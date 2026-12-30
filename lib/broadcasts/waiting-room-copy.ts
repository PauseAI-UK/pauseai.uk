// The WhatsApp waiting room's words (docs/concepts/broadcasts.md, "The waiting room"):
// what our number says in the chat, the staff page's, the notification of
// who's to check, and the problems it reports. The /whatsapp page's are
// with the site's (lib/content/pauseai-uk/whatsapp.ts).
import { count } from "@/lib/content/plural";
import { defineProblems } from "@/lib/problems";
import type { WaitingState } from "./waiting-room";

export const waitingRoomCopy = {
  // What our number says to them, in the chat.
  texts: {
    welcome:
      "Welcome to PauseAI UK! We're the civic movement dedicated to averting the risks of superintelligent AI.\n\nTo screen out bots, could you briefly introduce yourself and say why you're interested in PauseAI UK? Then we'll send you the link to our WhatsApp community.\n\nIf you tell us your postcode and email, we'll keep you up to date about future campaigns, including with your MP.",
    link: (link: string) => `Thanks, and welcome! Here's the link to join our WhatsApp community: ${link}`,
    // Once, to someone whose reply is only a postcode or email, before anyone checks it.
    askWhy:
      "Thanks! Could you also tell us a little about yourself and why you'd like to join? Then we'll send you the link.",
    // Once, to someone to check who writes again.
    checking: "Thanks, someone will check and get back to you soon.",
  },
  page: {
    intro: "People joining our WhatsApp community",
    tabsLabel: "Who's in the waiting room",
    tabs: {
      held: "To check",
      "let-in": "Approved",
      dismissed: "Rejected",
      asked: "Gone quiet",
      // Numbers that wrote to us without answering a text or asking to join, once they've been answered.
      stray: "Other chats",
    } satisfies Record<WaitingState, string>,
    none: {
      held: "Nobody to check.",
      "let-in": "Nobody approved yet.",
      dismissed: "Nobody rejected.",
      asked: "Nobody has gone quiet.",
      stray: "No other chats.",
    } satisfies Record<WaitingState, string>,

    // Under the name of someone who hasn't written since asking to join.
    noReply: "No reply yet",
    heldWhy: "Why it needs checking",
    // On a stray number's row, where someone held has why: what it is, and what's to do.
    strayWhy: "Wrote to our number out of context.",
    // When the check couldn't be asked, or no community link was set.
    heldUnasked: "It couldn't be checked automatically.",
    letIn: "Approve",
    // In Approve's place once it's over a day since they last wrote, and for someone approved whom the link didn't
    // reach: it opens a chat with them in the staff member's own WhatsApp, the link typed, and approves them.
    message: "Message from your WhatsApp",
    // Beside that button in Approve's place, after the line saying WhatsApp won't let us reply.
    messageInstead:
      "Send them the community link from your personal WhatsApp instead. This also adds them as a supporter.",
    dismiss: "Reject",
    letInBy: (who: string, when: string) => `Approved by ${who}, ${when}`,
    letInByCheck: (when: string) => `Approved automatically, ${when}`,
    // Someone approved whose chat a staff member opened with that button: whether they sent anything isn't known.
    messagedBy: (who: string, when: string) => `Messaged by ${who} from their own WhatsApp, ${when}`,
    dismissedBy: (who: string, when: string) => `Rejected by ${who}, ${when}`,
    // Approved more than a day after they last wrote, when WhatsApp no longer takes our own words.
    linkNotSent: "Link not sent, it's been over a day since they last wrote. DM them instead.",
    link: {
      title: "Community link",
      // The button while no link is set.
      set: "Set the community link",
      setBy: (who: string, when: string) => `Set by ${who}, ${when}`,
      label: "New link",
      hint: "Reset the community's invite link in WhatsApp every month or so, then paste the new one here.",
      save: "Save",
    },
    refused: {
      gone: "Their record has been erased, so there's nothing to approve or reject.",
      "not-a-link": "That isn't a WhatsApp invite link. They start https://chat.whatsapp.com/",
      "no-link": "Set the community link first.",
    },
  },
  // The notification of everyone in To check, emailed when someone first waits and every 12 hours while anyone
  // does; the waiting room lists them, so it shows no strip. `people` is how many.
  notification: {
    title: "Approve new supporters in the WhatsApp waiting room",
    detail: (people: number) =>
      `${count(people, "person is", "people are")} waiting in the WhatsApp waiting room to be approved, rejected or answered. WhatsApp lets us reply only within a day of their message.`,
    action: "Open the waiting room",
  },
};

/** The places on the site a join button is, by the code it gives (whatsappJoinPath), as staff would say them. */
const PLACES: Record<string, string> = {
  footer: "the site's footer",
  "get-involved": "the home page",
  people: "the People page",
  blog: "a blog post",
  site: "the site",
};

/**
 * Where someone came from, by the code of the button they pressed: a place
 * on the site, or a page named by it ("parents", the Parents page).
 */
export function cameFromWords(code: string): string {
  const place =
    PLACES[code] ??
    `the ${code
      .split("-")
      .map((word) => word[0].toUpperCase() + word.slice(1))
      .join(" ")} page`;
  return `came from ${place}`;
}

export const waitingRoomProblems = defineProblems("waiting-room", {
  // A reply wasn't checked, as Claude couldn't be asked. It goes to staff to check.
  checkFailed: "The waiting room's check couldn't be asked",
  // A message to someone in the waiting room didn't go. A link waits for their next message.
  notSent: (p: { code: number }) =>
    `A message to someone in the WhatsApp waiting room didn't go: WhatsApp's error ${p.code}`,
});

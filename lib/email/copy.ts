// The sending layer's words that the server or pure code uses: the blocked
// addresses' (both pages' and their parts'), the alert of a politician's
// address blocked by an email that wasn't a letter, the names of our own
// inboxes, the email about a connected Gmail Google disconnected, and the
// problems sending and connected Gmail report. The staff pages' own are in
// app/(staff)/staff/_components/email/copy.ts.
import { plural } from "@/lib/content/plural";
import { STAFF_WORDS_LOCALE } from "@/lib/staff-vocabulary";
import { defineProblems, type SafeText } from "@/lib/problems";
import type { BlockKind, FoundBy } from "./block-filters";
import type { ProblemKind, Purpose } from "./email.server";

export const emailCopy = {
  // The pages of blocked addresses (/staff/politicians/addresses-to-fix and
  // /staff/supporters/blocked-addresses), and the bounces and complaints that blocked them. Each page's title and
  // intro are its feature's: politiciansCopy.addressesToFix and supportersCopy.blockedAddresses.
  emails: {
    // Over the list: how many are blocked, of those the filters find.
    count: (n: number) => `${n} blocked ${plural(n, "address", "addresses")}`,
    // Instead of the table, when no address is blocked, or none of the cause filtered for.
    noBlocks: "No addresses are blocked.",
    // In the Backend column, and its filter (BACKENDS in lib/email/block-filters.ts), who told us: Postmark, a bounce
    // found in someone's Gmail, CiviCRM, for a hold, or WhatsApp, refusing a text.
    from: { gmail: "Gmail", postmark: "Postmark", civicrm: "CiviCRM", whatsapp: "WhatsApp" },
    // Why it's blocked: what happened, whoever told us, as the lozenge after its details says who. A hold is CiviCRM's, which
    // gives no reason, though it's usually bounces. WhatsApp's refusal may also be someone who hasn't accepted its
    // latest terms, or whose app is too old.
    kinds: {
      hard: "Bounced, for good",
      soft: "Bounced, for now",
      complaint: "Marked as spam",
      hold: "“On hold” in CiviCRM",
      "not-on-whatsapp": "Not on WhatsApp",
    } satisfies Record<ProblemKind | BlockKind, string>,
    // The headings the causes are under in their filter, by what was sent: an email or a text.
    channels: { email: "Email", text: "Text" },
    // The reason kept for a hold, as CiviCRM gives none.
    holdReason: "Usually as its emails to it bounced",
    // A number's reason: WhatsApp couldn't deliver a text, and when texts try it again, after UNREACHABLE_MONTHS
    // (lib/broadcasts/unreachable.server.ts); once that's past, the next text does.
    triesFrom: (date: string) => `WhatsApp unable to deliver to it. Will try it again from ${date}.`,
    triesNext: "WhatsApp unable to deliver to it. Will try again on next message to it.",
    columns: {
      address: "Address",
      kind: "Blocked because",
      since: "Since",
      reason: "Details",
      // Who told us, as the other lists' Backend column says how an email went.
      backend: "Backend",
      whose: "Whose",
      refused: "Times blocked",
      at: "When",
      // What found the address or number out: the email that bounced, a letter or one of ours, or a text.
      sent: "Blocked while sending",
      // Beside it: which one, such as a broadcast's title or who a letter was to.
      sentDetail: "Which one",
    },
    // The email was a letter: before the name of the politician it was to, the two linked to the letter.
    letterTo: "Letter to",
    // Each type of email (Purpose in lib/email/email.server.ts); a broadcast's links to its copy, an email or a text.
    purposes: {
      letter: "Letter",
      "letter-copy": "Supporter's copy of their letter",
      relay: "Message relayed to an MP",
      "supporter-notice": "Notice to a supporter",
      "office-notice": "Notice to an MP's office",
      "forwarded-reply": "Forwarded reply",
      "staff-login": "Staff login link",
      "staff-alert": "Staff alert",
      "staff-report": "Staff report",
      mailing: "Mailing",
      "mailing-test": "Test copy of a mailing",
      broadcast: "Broadcast",
      "preferences-link": "Contact preferences link",
      "bulk-notice": "Notice about bulk emails",
      "conference-notice": "Notice about a conference sign-up",
      "broadcast-answer": "Answer to a reply to a broadcast",
      "mailing-answer": "Answer to a reply to a mailing",
      "second-send": "⁂ Second send of a letter",
      "second-send-copy": "⁂ Supporter's copy of the second send of their letter",
    } satisfies Record<Purpose, string>,
    // The filter of what was being sent when it was blocked (FOUND_BY in lib/email/block-filters.ts), named as its
    // column is: each type of email folded into one of four, a broadcast's texts too; then, for nothing the site
    // sent, a hold, a bounce of an email sent from a mailbox, or one it can't place.
    foundBy: {
      broadcast: "Broadcast",
      letter: "Letter",
      mailing: "Mailing",
      other: "A site email",
      held: "On hold in CiviCRM",
      mailbox: "Manually sent in Gmail",
      unrecorded: "Not recorded",
    } satisfies Record<FoundBy, string>,
    // Where Unblock would be, for what staff can't unblock: a complaint, which only the person can undo, and a bounce
    // the provider won't send to again.
    cantReset: { complaint: "Marked us as spam", provider: "Postmark permablocked" },
    // In the unblock form's field, and its name: the note for the audit log. In a row's bubble, the label over the field.
    note: "Why unblock it?",
    unblock: "Unblock",
    // A row's button in a list of blocked addresses, which opens the bubble that asks why; and the button that closes it.
    unblockOpen: "Unblock…",
    cancel: "Cancel",
    // A row's button that opens its history, and what's in it, newest first (BlockEvent in lib/oversight/blocks.server.ts):
    // a bounce or complaint by its cause, in the words of whoever told us, and the mailbox a bounce was read from; the
    // text WhatsApp refused, by its broadcast; and staff unblocking it, with why.
    history: {
      open: "History",
      // In its place, when there's nothing more than what blocked it, which the row says.
      none: "No history",
      readFrom: (mailbox: string) => `Found in ${mailbox}'s mailbox`,
      refused: "WhatsApp couldn't deliver",
      unblocked: (by: string) => `Unblocked by ${by}`,
    },
  },
  // A politician's address blocked, as a notification (address-notifications.server.ts): whose; how it clears; for
  // the email, the address, what the mail server said, and a bounce read from a Gmail mailbox's link there; the
  // button, to the politician's page, where the address is changed. Postmark's reason sometimes ends in a full stop and sometimes doesn't.
  addressBlocked: {
    title: (mp: string) => `An email to ${mp} bounced`,
    detail: "We and supporters can't send mail to this politician until it is changed or unblocked.",
    address: (address: string) => `Address: ${address}`,
    said: (reason: string) => `The mail server said: “${reason.replace(/\.+$/, "")}.”`,
    bounce: (link: string) => `View the bounce message in Gmail: ${link}`,
    action: "Change the address",
  },
  // A notification email's subject, for a kind that counts things, such as replies: its title, then how many, as a
  // strip's pill says it on the page (notify.server.ts).
  notificationCount: (title: string, count: number) => `${title} (${count})`,
  // A line of a notification email for each email it's about, such as one in a shared mailbox the site couldn't
  // account for: what it is, as its feature's copy ends it, then its link in Gmail (notify.server.ts).
  notificationMessage: (words: string, link: string) => `- ${words} ${link}`,
  // The line at the foot of every notification email, under a signature's "-- ", linking to the Notifications table
  // on your own account's page (notify.server.ts): the link after it in the text, the link itself in the HTML. One
  // email goes to everyone it's for, so it can't say why it came to you.
  notificationFooter: "Change what you're emailed about",
  // The names our own inboxes go by on the emails the site sends them: the policy inbox an MP's reply is forwarded to.
  inboxNames: {
    policy: "PauseAI UK policy",
  },
  // A connected Gmail Google disconnected, as a notification (gmail-notifications.server.ts): whose; what stops till
  // it's connected again, letters for the letters inbox and mailings for anyone else's; the button, to the account
  // page, where it's connected by whoever logs in as it.
  gmailDisconnected: {
    title: (account: string) => `${account}'s Gmail is disconnected`,
    detail: (lettersInbox: boolean) =>
      lettersInbox
        ? "Letters to MPs, and the replies to them, wait until it's connected again."
        : "Mailings sent using that mailbox, and replies, will be paused until it's connected again.",
    action: (account: string) => `Log in as ${account} and connect it`,
  },
  // What the problems of sending something to one person say of it (sendWithCare in send-with-care.server.ts),
  // after its name, which each feature gives: "Letter 12", "Relay 3".
  sends: {
    // Something went wrong before an email went: the letter or broadcast copy is back in line for the next run.
    notSentYet: (what: string) => `${what} couldn't be sent, it will be tried again`,
    // An email went, but recording that failed: a person must check, as sending it again would send it twice.
    sentUnrecorded: (what: string) => `${what} was sent, but couldn't be marked as sent. Check before sending it again`,
    // Its send broke off with no answer, so the provider may have taken it: a person must check, as sending it again
    // could send it twice.
    mayHaveGone: (what: string) =>
      `${what} may have been sent, as the send broke off before an answer came. Check before sending it again`,
    // The sending job marked it uncertain, as a run left it sending: it's never sent again, so a person looks in the
    // Sent mail it would be in. One thing from the letters inbox, by its name; or letters, by their IDs, from
    // `mailbox`, as a sentence names it: "the letters inbox", or an account's address.
    uncertain: (what: string) => `${what} may have been sent, and needs checking in the letters inbox's Sent folder`,
    lettersUncertain: (letters: readonly number[], mailbox: string) => {
      const which = new Intl.ListFormat(STAFF_WORDS_LOCALE).format(letters.map(String));
      const [letter, needs] = [plural(letters.length, "Letter", "Letters"), plural(letters.length, "needs", "need")];
      return `${letter} ${which} may have been sent, and ${needs} checking in ${mailbox}'s Sent folder`;
    },
  },
};

// What went wrong sending, without stopping the work (lib/problems.ts). Each can happen in a job or not: in a job,
// staff see it on the job's page and in the email; not in one, it's kept as an error
// (lib/oversight/errors-seen.server.ts), on the errors page and emailed to staff.
export const emailProblems = defineProblems("email", {
  // Staff disconnecting their Gmail: it disconnects as normal, but Google still holds the permission. No job
  // reaches it, so it's always kept as an error.
  tokenNotRevoked: (p: { account: SafeText }) => `${p.account}'s Gmail token couldn't be revoked at Google`,
  // A staff member pressed Connect Gmail and agreed at Google, but the last step failed: Google refused, or the
  // site couldn't save the connection. Their own page tells them to try again; this is for whoever reads the
  // errors. Not in a job, so it's always kept as an error.
  gmailNotConnected: "Connecting a staff member's Gmail failed at the last step",
  // An email didn't go, as Postmark errored, or, for one going by Gmail, as it couldn't go by that account.
  sendFailed: (p: { purpose: Purpose }) => `An email of type '${p.purpose}' couldn't be sent`,
  sendFailedByGmail: (p: { purpose: Purpose; account: SafeText }) =>
    `An email of type '${p.purpose}, by Gmail as ${p.account}' couldn't be sent`,
  // An email went, but logging it failed, so the list of sent emails doesn't have it.
  sentUnrecorded: (p: { purpose: Purpose }) => emailCopy.sends.sentUnrecorded(`An email of type '${p.purpose}'`),
});

// The words of letters to politicians that the server or pure code uses, as
// well as the staff pages: letters and their list, every email to and from
// politicians, the letters inbox's reading, one-off emails, how a copy of
// something sent to many went, and the problems and notifications of
// sending letters. The staff pages' own are in
// app/(staff)/staff/_components/letters/copy.ts.
import { STAFF_WORDS_LOCALE } from "@/lib/staff-vocabulary";
import { count } from "@/lib/content/plural";
import { emailCopy } from "@/lib/email/copy";
import { defineProblems, type SafeText } from "@/lib/problems";
import type { NotUnderstoodReason } from "@/lib/import-run-types";
import type { CountedState, TaggedState } from "./copy-states";
import type { LetterStatus, RecordedLetterEvent } from "./status";
import type { LetterBackend } from "./list-search";

export const lettersCopy = {
  letters: {
    title: "Letters to MPs",
    // Over the list: how many there are.
    total: (total: number) => count(total, "letter", "letters"),
    search: "Sender or MP",
    // The Replied filter: whether the MP replied.
    // The Replied filter: what came back to a letter.
    answered: { yes: "Written reply", auto: "Automatic reply only", no: "No reply" },
    // The titles of a letter's own page, and of a supporter's letters' page.
    oneTitle: (from: string, to: string) => `Letter from ${from} to ${to}`,
    fromTitle: (name: string) => `Letters from ${name}`,
    // A letter's own step of the trail above its page, after its campaign or mailing.
    crumb: "Letter",
    // Who PauseAI's letters are from, in a letter's title.
    fromPauseai: "PauseAI UK",
    // Who wrote a supporter's letter, on Politicians pages, where the supporter isn't named.
    constituent: "Constituent",
    // A recipient's letter that was personalised, which Airtable kept.
    personalised: "personalised",
    // A letter's own page: its facts beside the list's, and the way to read it as it was sent.
    detail: {
      subject: "Subject",
      sent: "Sent",
      mailing: "Mailing",
      personalised: "Personalised",
      historyTitle: "History",
      // The card of what the letter asks, when it makes an ask.
      ask: "Ask",
      // Under the ask a supporter's letter makes, before its campaign's name.
      basedOn: "Based on the campaign",
      noHistory: "Nothing recorded yet.",
      // What a change of status recorded, each field's name before its value: Postmark's, a bounce's, a reply's.
      // Partial, as it's read from what was recorded, where a field not here is named as it was recorded.
      fields: {
        messageId: "Message ID",
        type: "Type",
        description: "Description",
        reason: "Reason",
        // What Gmail said when it refused to send a mailing's letter, as it said it.
        detail: "Gmail said",
        email: "Address",
        from: "From",
        to: "To",
        cc: "Cc",
        replyTo: "Reply-To",
        subject: "Subject",
        // What sending from Gmail and reading its mailbox record.
        name: "Name",
        account: "Gmail",
        status: "Code",
        bcc: "Bcc",
        notice: "Notice",
        uncertain: "Which letter",
        // Who did it: a staff member, on a copy of a broadcast's history; and how they told us, of an opt-out.
        by: "By",
        how: "How they told us",
        // Why WhatsApp couldn't deliver a text, as it said it.
        code: "WhatsApp's code",
        title: "WhatsApp said",
      } as Partial<Record<string, string>>,
      // The value of uncertain: the reply named none of the supporter's letters to the MP, so it was put with the newest.
      uncertainLetter: "A guess: their newest to this MP, as the reply didn't say which it answers",
      // A reason, recorded as a word, in words: why a letter, copy or relay waits or wasn't relayed. Partial, as it's
      // read from what was recorded, where a reason not here is shown as it was recorded.
      reasons: {
        not_connected: "The letters inbox isn't connected",
        daily_limit: "The letters inbox reached its daily limit",
        failed: "Gmail refused it or couldn't be reached; it'll try again in every hour",
        blocked: "The address is blocked, as it bounced",
        not_verified: "It failed authentication, so may be forged",
        over_cap: "Over the letter's limit on relays, in case of a loop",
      } as Partial<Record<string, string>>,
      // What a notice to the supporter said. Partial, as it's read from what was recorded, where a notice not here is
      // shown as it was recorded.
      notices: {
        bounced: "Their message hasn't reached the MP",
        resent: "It has now gone",
        notResent: "It wasn't sent within a week, and we gave up",
      } as Partial<Record<string, string>>,
      // Under a reply, what was done with it: each line's name, before who to; "Not forwarded" when it went to no one.
      handling: {
        forwarded: "Forwarded to",
        not_forwarded: "Not forwarded to",
        nowhere: "Not forwarded",
        failed: "Forward failed",
      },
      // Why, under each line of what was done with a reply.
      handlingReasons: {
        policy_inbox: "Every reply goes to the shared inbox",
        sender: "The sender, who wasn't sent it",
        copied: "Already in its To or Cc",
        own_follow_up: "It's their own follow-up",
        bounce_address: "Came to the bounce address",
        // A reply that came to one of our Gmail inboxes, so isn't forwarded there again.
        gmail: "Already in our Gmail inbox",
        refused: "Postmark refused it",
        blocked: "The address is blocked",
      },
    },
    none: "No letters.",
    // Each status a letter can have, and each event in its history.
    status: {
      sending: "Sending",
      sent: "Sent",
      // A mailing's letter refused by what sent it, which made it Not sent.
      failed: "Refused, so not sent",
      // Left sending by a run that stopped: it may have gone, or not, so it isn't sent again; a person checks.
      uncertain: "Uncertain",
      not_sent: "Not sent",
      bounced: "Bounced",
      spam_complaint: "Spam complaint",
      replied: "Replied",
      auto_reply: "Auto-reply",
      // PauseAI's letters of a mailing written here, before and instead of sending.
      scheduled: "Scheduled",
      cancelled: "Cancelled: we stopped the mailing",
      skipped: "Skipped",
      // A supporter's letter from the letters inbox, waiting to go, and what's done with it and the messages both ways.
      queued: "Queued",
      copy_sent: "Copy sent to supporter",
      copy_held: "Copy held",
      copy_bounced: "Copy bounced",
      copy_delayed: "Copy delayed",
      // The supporter's copy, left sending by a run that stopped: it may have reached them, or not.
      copy_uncertain: "Copy uncertain",
      relayed: "Relayed",
      relay_queued: "Relay queued",
      relay_held: "Relay held",
      relay_bounced: "Relay bounced",
      relay_delayed: "Relay delayed",
      relay_uncertain: "Relay uncertain",
      not_relayed: "Not relayed",
      notice: "Supporter told",
      office_told: "MP's office told",
      // Its campaign's second send (lib/letters/second-send.server.ts), and the supporter's copy of it.
      second_sent: "⁂ Second send sent",
      second_uncertain: "⁂ Second send uncertain",
      second_bounced: "⁂ Second send bounced",
      second_copy_sent: "⁂ Copy of second send sent to supporter",
      second_copy_held: "⁂ Copy of second send held",
      second_copy_uncertain: "⁂ Copy of second send uncertain",
      second_copy_bounced: "⁂ Copy of second send bounced",
    } satisfies Record<LetterStatus | RecordedLetterEvent, string>,

    columns: {
      created: "Written",
      sent: "Sent",
      from: "From",
      to: "To",
      campaign: "Campaign",
      // The share of the sent letter's words that weren't in the campaign's draft.
      ownWords: "Own words",
      backend: "Backend",
      status: "Status",
      replied: "Replied",
      history: "History",
    },
    // A letter's own words, as a percentage of its words.
    ownWords: (share: number) => `${Math.round(share * 100)}%`,
    // What sent a letter: pauseai.info's old form, whose letters are copied from Airtable, or this site, by Postmark
    // or by a staff member's Gmail.
    backends: { airtable: "Airtable", postmark: "Postmark", gmail: "Gmail" } satisfies Record<LetterBackend, string>,
    // The filter by the MP's markers, which are the politicians list's.
    mpFlag: "MP marked",
  },
  allLetters: {
    title: "Correspondence",
    // Under the title.
    subtitle: "All emails to and from notable people",
    // Over the list: how many there are.
    total: (total: number) => count(total, "email", "emails"),
    search: "Sender, politician or topic",
    // Who a letter is from, the filter's name and its choices.
    from: "Started by",
    fromKinds: {
      supporter: "Supporters",
      pauseai: "PauseAI",
      politician: "Politicians",
      other: "Other",
    },
    // In a one-off thread's first column, in place of a status.
    oneOff: "One-off",
    // The filter by what a row is, under the Topic column's name.
    types: { campaign: "Campaign", mailing: "Mailing", "one-off": "One-off" },
    // What opens a one-off thread, in its first column.
    theThread: "Thread →",
    // Under the title: what the one-offs are.
    intro: (inbox: string) =>
      `One-off emails are threads copied to ${inbox} that aren't part of a mailing or a campaign.`,
    // When it was sent.
    sent: "Sent",
    // Whether it got a written reply, or got one in a window.
    replied: "Replied",
    repliedChoices: { yes: "Any time", no: "No reply" },
    // What a row is about, and after it, plain, which kind of thing that is.
    topic: "Topic",
    topicKinds: { campaign: "campaign", mailing: "mailing", oneOff: "one-off" },
    noneFound: "No emails found.",
    // A download's column: the address of each row's page on the site.
    page: "Page",
  },
  // The letters inbox, which supporters' letters to MPs go from (lib/letters/letters-inbox-reading.server.ts).
  lettersInbox: {
    // The labels reading puts on each message in Gmail, by what it made of it.
    labels: {
      relayed: "Relayed",
      noted: "Noted",
      spam: "Spam",
      notUnderstood: "Not understood",
    },
    // After the account's line in a run.
    result: (a: { relayed: number; spam: number; uncertain: number }) =>
      `${a.relayed} relayed, ${a.spam} spam, ${a.uncertain} matched to a letter only as its latest.`,
    // Each message not understood, a line each, with a link to it in Gmail.
    notUnderstood: "Not understood:",
    reasons: {
      unknown_proxy: "to a proxy we don't have",
      no_proxy: "to none of our proxies",
      stranger: "from neither the supporter nor their MP's office",
      not_verified: "failed authentication",
      over_cap: "over its letter's limit on relays",
      bounce: "a bounce of nothing we sent",
    } satisfies Record<NotUnderstoodReason, string>,
    openInGmail: "Open in Gmail",
    // Behind the "i" after it: what a screen reader calls the "i"; then, for someone Gmail shows their own inbox,
    // which mailbox it needs and how to add it.
    gmailHelp: {
      name: "About Open in Gmail",
      title: (account: string) => `Logged in as ${account}?`,
      words: (account: string) =>
        `This opens the thread in that mailbox. If Gmail shows your own inbox, add ${account} as an account in Gmail (your picture at the top right, then Add another account) and try again.`,
    },
    // Mail a read couldn't account for, as news (lib/jobs/inbox-notifications.server.ts): which inbox, as the pill
    // says how many; what to do; each message, a line on the strip and in the email, with why, before its link in
    // Gmail.
    alert: {
      title: (inbox: string) => `Check MP emails not relayed from ${inbox}`,
      detail:
        "Open each in Gmail. If it's from an MP's office at an address we don't know, add the address to the politician's page, then press Read again on the Correspondence page and it will be relayed. Otherwise deal with it by hand: forward it, answer it, or leave it.",
      line: (m: { from: string; subject: string; why: string }) => `${m.from}, "${m.subject}": ${m.why}.`,
    },
    // After Open in Gmail on each line of the strip: reads the email again, as if it had just arrived. Relayed, its
    // line goes; otherwise what reading it made of it, beside the button.
    readAgain: {
      button: "Read again",
      refusals: {
        gone: "Someone has relayed or dismissed this email since you opened the page.",
        noted: "It needs nothing doing, so it wasn't relayed.",
        spam: "Gmail has it in Spam, so it wasn't relayed.",
        unknown_proxy: "It's addressed to a proxy address we don't have, so it can't be relayed.",
        no_proxy: "It isn't addressed to any of our proxy addresses, so it can't be relayed.",
        stranger: "We still don't know the sender. Add their address to the politician's page, then try again.",
        not_verified: "Gmail couldn't confirm who sent it, so it wasn't relayed.",
        over_cap: "Its letter has had too many emails relayed this hour. Try again later.",
        bounce: "It's a bounce of an email we didn't send, so there's nothing to relay.",
      },
    },
  },
  oneOff: {
    // The page's title, and a thread's way back.
    title: "One-off emails",
    columns: {
      when: "Last message",
      subject: "Subject",
      messages: "Messages",
      answered: "Answered",
      politician: "Politician",
      participants: "Participants",
      mailbox: "Mailbox",
    },
    answers: { yes: "Yes", no: "No" },
    noPolitician: "Parliament address",
    noSubject: "(no subject)",
    thread: "The thread",
    // A thread's page's title: who wrote in it, "with" the one when only one did.
    between: (who: string[]) =>
      who.length === 1
        ? `Thread with ${who[0]}`
        : `Thread between ${new Intl.ListFormat(STAFF_WORDS_LOCALE).format(who)}`,
    // A thread's own step of the trail above its page: the title's first word.
    crumb: "Thread",
    unreadable: "This message couldn't be read.",
    // A message rebuilt from a forward's quote of it, at the right of its subject: who forwarded it.
    rebuilt: (forwarder: string) => `Quoted in ${forwarder}'s forward`,
    // A forward with no note over what it carries.
    forwardedAlone: "(Forwarded without a message)",
    // Beside the thread: the politicians it's linked to.
    people: {
      title: "Linked politicians",
      none: "None",
    },
    // On a politician's and a supporter's page.
    onPageTitle: "One-off emails",
    unmatchedAlert: {
      title: "Check emails in policy@ that matched no politician",
      detail:
        "Some emails arrived in the policy@ inbox and weren't kept, because they didn't match a politician. Work out who they're from, and widen the rule or add exceptions.",
      // A line for each, on the strip and in the email: its sender and subject, before its link in Gmail.
      line: (from: string, subject: string) => `${from}: "${subject}"`,
      // After the list, when it's full: how many more there are.
      more: (n: number) => `And ${n} more.`,
    },
  },
  // How a copy of something sent to many went, a broadcast's to a supporter or a letter to a politician, in states
  // (lib/letters/copy-states.ts; docs/domain-concepts.md, "How a copy went"). Each is one colour: red bad, amber sad, green
  // good, blue for staff to do, grey normal.
  copyStates: {
    // Over its recipients, how many are in each state, and the heading over those a count lists.
    counts: {
      sent: "sent",
      delivered: "delivered",
      read: "read",
      replied: "replied",
      answered: "answered",
      look: "to check",
      "opted-out": "opted out",
      spam: "marked spam",
      error: "error",
      unreached: "didn't reach",
      "not-sent": "not sent",
      // A broadcast's copy not there yet and still being tried: WhatsApp turned it away for now, Postmark soft-bounced
      // it, or Postmark has said nothing of it.
      held: "delayed",
      // A broadcast's copy whose turn hasn't come yet, or that's being sent.
      "to-go": "queued",
    } satisfies Record<CountedState, string>,
    tabs: {
      sent: "Sent",
      delivered: "Delivered",
      read: "Read",
      replied: "Replied",
      answered: "Answered",
      look: "Replies to check",
      "opted-out": "Opted out because of this",
      spam: "Marked as spam",
      error: "Something went wrong",
      unreached: "Didn't reach them",
      "not-sent": "Not sent",
      held: "Delayed, still trying",
      "to-go": "Queued",
    } satisfies Record<CountedState, string>,
    // On its page, its counts in groups, each under its total: those that went, those still to go, and those that didn't.
    groups: { went: "went", toGo: "still to go", gone: "didn't go" },
    // In a list, after the counts that need a look, the rest folded behind how many are fine; or all.
    andFine: (n: number) => `and ${n.toLocaleString(STAFF_WORDS_LOCALE)} fine`,
    allFine: (n: number) => `all ${n.toLocaleString(STAFF_WORDS_LOCALE)} fine`,
    // A recipient's one tag: its state, and why, by state and why (state:why), or its state alone. Every state has
    // words of its own; a why is open, so only some have words, and one without says its state's.
    tags: {
      queued: "Queued",
      scheduled: "Scheduled",
      sending: "Sending",
      // A broadcast's copy not there yet, by what's delaying it: WhatsApp turned it away, as the person has had too many
      // marketing messages lately; Postmark soft-bounced it, and is trying again; or Postmark took it and has said
      // nothing of it for SILENT_MINUTES.
      "held:whatsapp-limit": "Delayed: WhatsApp limit",
      "held:soft-bounce": "Delayed: soft bounce",
      "held:postmark-silent": "Delayed: Postmark silent",
      // A copy delayed, or not reaching them, always has a why, so its state's own words show only for a why not here.
      held: "Delayed",
      "to-go": "Queued",
      sent: "Sent",
      // A letter that only an automatic reply has come back to, such as an out-of-office.
      "sent:auto-reply": "Sent: auto-reply",
      delivered: "Delivered",
      read: "Read",
      replied: "Replied",
      answered: "Answered",
      look: "To check: replied",
      "opted-out": "Opted out",
      "opted-out:whatsapp-reply": "Opted out: replied “stop”",
      "opted-out:postmark-complaint": "Opted out: marked as spam",
      "opted-out:link": "Opted out: unsubscribe link",
      "opted-out:list-unsubscribe": "Opted out: unsubscribe link",
      "opted-out:reply": "Opted out: by reply",
      // A politician's office marked our letter as spam.
      spam: "Marked spam",
      error: "Error",
      "error:gmail": "Error: Gmail refused it",
      "error:postmark": "Error: Postmark refused it",
      "error:whatsapp": "Error: WhatsApp refused it",
      "error:unfinished": "Error: send cut off",
      // A broadcast's copy it never sent, as it stopped by itself, whyever: its page's strip says why.
      "error:limit": "Error: broadcast stopped",
      "error:civicrm": "Error: broadcast stopped",
      "error:pull": "Error: broadcast stopped",
      "error:template": "Error: broadcast stopped",
      "error:late": "Error: broadcast stopped",
      "error:failing": "Error: broadcast stopped",
      "error:approval": "Error: broadcast stopped",
      // A broadcast's copy still delayed when its days ran out (SENDING_DAYS), by what delayed it.
      "error:whatsapp-limit": "Error: WhatsApp limit",
      "error:soft-bounce": "Error: soft bounce",
      "error:postmark-silent": "Error: Postmark silent",
      // As held, above.
      unreached: "Didn't reach",
      "unreached:bounced": "Didn't reach: bounced",
      "unreached:not-on-whatsapp": "Didn't reach: not on WhatsApp",
      "not-sent": "Not sent",
      "not-sent:cancelled": "Not sent: we cancelled",
      "not-sent:unsubscribed": "Not sent: opted out before",
      "not-sent:whatsapp": "Not sent: opted out before, in WhatsApp",
      "not-sent:no-permission": "Not sent: consent ended",
      "not-sent:not-going": "Not sent: no longer going",
      "not-sent:suppressed": "Not sent: PauseAI Global",
      "not-sent:blocked": "Not sent: address blocked",
      "not-sent:not-on-whatsapp": "Not sent: not on WhatsApp",
      // A text whose number isn't in international format (+, the country code, then the number).
      "not-sent:bad-number": "Not sent: number bad format",
      // A mailing's letter to a politician who has left office, or has no address we know.
      "not-sent:left-office": "Not sent: left office",
      "not-sent:no-email": "Not sent: no email address",
    } satisfies Record<TaggedState, string> & Partial<Record<`${TaggedState}:${string}`, string>>,
  },
};

// What went wrong without stopping the work (lib/problems.ts). Each can happen in a job or not: in a job, staff see
// it on the job's page and in the email; not in one, it's kept as an error (lib/oversight/errors-seen.server.ts), on
// the errors page and emailed to staff.
export const letterProblems = defineProblems(
  "letters",
  {
    // Something went wrong sending a queued letter. It's back in the queue, and the writer is told it's on its way.
    letterNotSent: (p: { letter: number }) => `Letter ${p.letter} couldn't be sent, so it's gone back in the queue`,
    // A letter, a supporter's copy of one, or a relay: it went, but recording that failed; its send broke off with no
    // answer, so it may have gone; or, for a copy or a relay, something went wrong before it went.
    letterSentUnrecorded: (p: { letter: number }) => emailCopy.sends.sentUnrecorded(`Letter ${p.letter}`),
    letterMayHaveGone: (p: { letter: number }) => emailCopy.sends.mayHaveGone(`Letter ${p.letter}`),
    copyNotSentYet: (p: { letter: number }) => emailCopy.sends.notSentYet(`The supporter's copy of letter ${p.letter}`),
    copySentUnrecorded: (p: { letter: number }) =>
      emailCopy.sends.sentUnrecorded(`The supporter's copy of letter ${p.letter}`),
    copyMayHaveGone: (p: { letter: number }) =>
      emailCopy.sends.mayHaveGone(`The supporter's copy of letter ${p.letter}`),
    relayNotSentYet: (p: { relay: number }) => emailCopy.sends.notSentYet(`Relay ${p.relay}`),
    relaySentUnrecorded: (p: { relay: number }) => emailCopy.sends.sentUnrecorded(`Relay ${p.relay}`),
    relayMayHaveGone: (p: { relay: number }) => emailCopy.sends.mayHaveGone(`Relay ${p.relay}`),
    // A letter's second send (second-send.server.ts), and the supporter's copy of it, as the first's and its copy's.
    secondNotSentYet: (p: { letter: number }) => emailCopy.sends.notSentYet(`⁂ The second send of letter ${p.letter}`),
    secondSentUnrecorded: (p: { letter: number }) =>
      emailCopy.sends.sentUnrecorded(`⁂ The second send of letter ${p.letter}`),
    secondMayHaveGone: (p: { letter: number }) =>
      emailCopy.sends.mayHaveGone(`⁂ The second send of letter ${p.letter}`),
    secondCopyNotSentYet: (p: { letter: number }) =>
      emailCopy.sends.notSentYet(`⁂ The supporter's copy of the second send of letter ${p.letter}`),
    secondCopySentUnrecorded: (p: { letter: number }) =>
      emailCopy.sends.sentUnrecorded(`⁂ The supporter's copy of the second send of letter ${p.letter}`),
    secondCopyMayHaveGone: (p: { letter: number }) =>
      emailCopy.sends.mayHaveGone(`⁂ The supporter's copy of the second send of letter ${p.letter}`),
    // On a job's run, so on its page and in the email: something the job carried on past. The Gmail read, for a
    // one-off thread's other messages, where they're tried with each new one: a message Gmail wouldn't give, by ID.
    unreadable: (p: { message: SafeText }) => `Messages that Gmail has but refused to give us: ${p.message}`,
    // On the sending job's run: what it marks uncertain, as a run left it sending. Each may have gone from the
    // letters inbox and is never sent again, so a person looks. The supporters' letters to their MPs together, by
    // their IDs; a supporter's copy and a relay each by itself. Amber, as the job did its work.
    lettersUncertain: (p: { letters: readonly number[] }) =>
      emailCopy.sends.lettersUncertain(p.letters, "the letters inbox"),
    copyUncertain: (p: { letter: number }) => emailCopy.sends.uncertain(`The supporter's copy of letter ${p.letter}`),
    relayUncertain: (p: { relay: number }) => emailCopy.sends.uncertain(`Relay ${p.relay}`),
    secondUncertain: (p: { letter: number }) => emailCopy.sends.uncertain(`⁂ The second send of letter ${p.letter}`),
    secondCopyUncertain: (p: { letter: number }) =>
      emailCopy.sends.uncertain(`⁂ The supporter's copy of the second send of letter ${p.letter}`),
  },
  { amber: ["lettersUncertain", "copyUncertain", "relayUncertain", "secondUncertain", "secondCopyUncertain"] },
);

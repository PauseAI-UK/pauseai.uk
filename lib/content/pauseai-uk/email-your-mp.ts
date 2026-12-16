// The Email your MP campaigns: what the form and the server need to know about
// each, and every word the tool shows or sends. Each campaign's page has its
// own words (app/(sites)/pauseai-uk/(site)/campaigns/<slug>/page.tsx).

// Relative, as next.config.ts imports this file and its loader resolves only its own "@/" imports.
import { CONTROLAI_LETTER_ASK, FRONTIER_AI_LETTER_ASK, type AskStatus, type AskStatuses } from "@/lib/asks/asks";
import { CODE_CAMPAIGNS } from "./campaigns";

/** The MP's answer to each ask, keyed by the ask's slug (lib/asks/asks.ts). */
export type MpStatuses = AskStatuses;

export type Attachment = {
  /** File name in public/pauseai-uk/pdfs/. */
  file: string;
  /** Thumbnail in public/pauseai-uk/pdfs/, shown on the form. */
  thumbnail: string;
  title: string;
  subtitle: string;
};

/** What the MP does to have done a campaign: give its ask the answer that agrees (ASK_KINDS, lib/asks/asks.ts). */
type Doable = {
  ask: string;
  /** The ask's status that means this MP has done what the campaign asks. */
  done: AskStatus;
};

/**
 * A campaign in the order the site moves people on in (CAMPAIGN_KINDS'
 * `movesOn`, lib/campaign-kinds.ts): one an MP can have done, or one nobody
 * has done, which is always there to move on to.
 */
export type MoveStep = { slug: string } & (Doable | { ask?: string; done?: undefined });

/**
 * A campaign as its pages and the form take it: its row's slug, title and
 * ask, and what the code says of it, if it's one of the code's. One an MP
 * can have done carries the order the site moves on in, so its page can
 * move on from them to the first they haven't.
 */
export type Campaign = {
  /**
   * Its page is /campaigns/<slug>: one of the code's has a page of its own,
   * app/(sites)/pauseai-uk/(site)/campaigns/<slug>/page.tsx, with the page's
   * own words. Letters in the database are keyed by it.
   */
  slug: string;
  /** Its name in the staff interface, and over the form on a page staff made. */
  title: string;
  /** What it asks the MP to do, if anything. */
  ask?: string;
  attachments: Attachment[];
  /** When each letter whose writer kept it goes again (lib/campaigns/second-send.ts), if staff set one: an ISO time. */
  secondSendAt?: string;
} & (
  | (Doable & DoneWords & { order: MoveStep[] })
  | { done?: undefined; alreadyDone?: undefined; movedOn?: undefined; order?: undefined }
);

/** The words of a campaign an MP can have done. */
type DoneWords = {
  /**
   * Shown instead of the form when the MP has already done it but the
   * page couldn't move on, because the browser wouldn't keep the lookup.
   */
  alreadyDone: string;
  /**
   * Shown on the next campaign's page when this one's page has moved on
   * to it, because the MP had already done this.
   */
  movedOn: string;
};

/** A code campaign's words for moving on, or nulls for one nobody has done. */
type MoveWords = DoneWords | { alreadyDone: null; movedOn: null };

/**
 * What the code says of one of its campaigns (CAMPAIGN_KINDS' `code`): its
 * attachments, and its words for moving on. Its title and ask are its row's.
 */
export type CodeCampaign = { slug: (typeof CODE_CAMPAIGNS)[number]; attachments: Attachment[] } & MoveWords;

/**
 * In priority order, as ./campaigns.ts lists them. Plain /campaigns
 * redirects to the first, and a campaign's page moves on to the first one
 * the MP hasn't done. The last is one nobody has done, so there's always one.
 */
export const campaigns: CodeCampaign[] = [
  {
    slug: CODE_CAMPAIGNS[0],
    alreadyDone: "Good news: your MP has already signed the letter to the PM.",
    movedOn:
      "Good news! Your MP has already signed the letter to the PM. You can write to them about this related campaign instead.",
    attachments: [
      {
        file: "Frontier-AI-Open-Letter.pdf",
        thumbnail: "Frontier-AI-Open-Letter.jpg",
        title: "Open Letter",
        subtitle: "To the Prime Minister",
      },
      {
        file: "Frontier-AI-Risks-Policy-Briefing.pdf",
        thumbnail: "Frontier-AI-Risks-Policy-Briefing.jpg",
        title: "Policy Briefing",
        subtitle: "On frontier AI risks",
      },
    ],
  },
  {
    slug: CODE_CAMPAIGNS[1],
    // No words for moving on: everyone is asked to go to the debate, so it's
    // always there to move on to.
    alreadyDone: null,
    movedOn: null,
    // The bill's PDFs aren't written yet.
    attachments: [],
  },
  {
    slug: CODE_CAMPAIGNS[2],
    // No ask: it's offered for every MP, even one who has signed the letter to the PM. Last, so plain /campaigns
    // doesn't go to it, and nobody is moved on to it, until it goes live.
    alreadyDone: null,
    movedOn: null,
    // The letter to the PM and the policy briefing aren't written yet.
    attachments: [],
  },
];

/** What the code says of its campaign whose slug this is, if there is one. */
export function campaignBySlug(slug: string): CodeCampaign | undefined {
  return campaigns.find((campaign) => campaign.slug === slug);
}

/** The campaign for the bill, whose page notes an MP who signed ControlAI's letter. */
export const SOBEL_BILL_CAMPAIGN = "support-sobel-bill";

/**
 * Whether the MP signed ControlAI's letter to the Prime Minister backing
 * the bill, from their statuses by ask's slug, which have none for an ask
 * they haven't answered. That doesn't count as having done the
 * bill's campaign, which asks them to the debate: it changes what its page
 * and letter say.
 */
export function signedControlAiLetter(statuses: Partial<Record<string, string>>): boolean {
  return statuses[CONTROLAI_LETTER_ASK] === "signed";
}

/** The form, its messages, and the page around it. */
export const copy = {
  pageTitle: "Email your MP",
  pageDescription: "Contact your Member of Parliament about AI safety",
  lookup: {
    nameLabel: "Your name",
    // Beside the postcode, so a browser fills both from a saved address. It
    // goes at the end of the letter, under their name.
    addressLabel: "First line of your address",
    addressHint: "You need to give your real address, as MPs only reply to their constituents.",
    postcodeLabel: "Your postcode",
    button: "Find my MP",
    looking: "Looking up",
    nameRequired: "Please enter your name.",
    addressRequired: "Please fill in your postal address.",
    // An email address typed in the address's first line.
    addressIsEmail: "Please give the first line of your postal address here.",
    postcodeRequired: "Please enter a postcode.",
    notFound: "Postcode not found.",
    noConstituency: "No parliamentary constituency found for this postcode.",
    noMp: "No MP found for your constituency.",
    failed: "Something went wrong on our end. Please try again in a moment.",
    // Above the MP's name, once found.
    yourMp: "Your MP",
    mpOf: (constituency: string) => `MP for ${constituency}`,
    // Outside production only, under the form: the first test postcode, and
    // the rest, with what each MP is for, behind an arrow.
    testPostcodes: "Dev site takes test postcodes only. Expand for more. Default one: ",
    testMpSigned: (ask: string) => `signed “${ask}”`,
    // The asks the test MPs have signed (lib/politicians/test-mps.json), by their titles in the asks table. Partial,
    // as the JSON can name any ask, and lib/politicians/test-mps.test.ts checks each it names has its title here.
    testMpAsks: {
      [FRONTIER_AI_LETTER_ASK]: "Frontier AI letter to the Prime Minister",
      [CONTROLAI_LETTER_ASK]: "ControlAI's letter to the Prime Minister",
    } as Partial<Record<string, string>>,
    testMpNoEmail: "no email",
    testMpBounces: "emails bounce",
    noEmail: "No email found for your MP.",
    // Their address bounced before: a letter waits until staff fix it.
    unreachable:
      "Your MP's email address isn't working at the moment. You can still write, we will send your letter as soon as it works.",
  },
  form: {
    emailLabel: "Your email",
    subjectLabel: "Subject",
    letterLabel: "Message",
    tips: ["Customise the email to yourself and your MP", "MPs are very busy - keep it short!"],
    attachments: "Attachments",
    // Goes to the preview page.
    preview: "Preview",
    emailRequired: "Please fill in your email address.",
    // When the browser won't keep the draft, so there's no preview to go to.
    storageFailed: "Sorry! Something went wrong with your browser, the message wasn't saved.",
  },
  // The map on a campaign's page (CampaignMap): every constituency, coloured by the letters its MP has had.
  map: {
    // Above it, each after its big number.
    letters: "⁂ letters sent to MPs",
    lobbying: "⁂ coming to lobby Parliament on 2 March",
    label: "⁂ Map of the UK's constituencies, coloured by how many letters each MP has had",
    // A constituency, hovered or tapped.
    mp: (name: string, party: string | null) => `⁂ MP: ${name}${party ? `, ${party}` : ""}`,
    noMp: "⁂ No MP at the moment",
    seatLetters: (n: number) =>
      n === 0 ? "⁂ No letters sent yet" : n === 1 ? "⁂ 1 letter sent" : `⁂ ${n.toLocaleString("en-GB")} letters sent`,
    seatLobbying: (n: number) => (n === 0 ? "⁂ No one coming to the lobby yet" : `⁂ ${n} coming to the lobby`),
    // The legend's bins of letters.
    legend: { none: "None yet", one: "1", few: "2–4", some: "5–9", many: "10+" },
  },
  // The page for writing the letter, after finding the MP.
  write: {
    title: "Write your letter",
    // A small link above the heading, back to the form for name, address and postcode, which a broadcast's link fills and skips.
    changeDetails: "Change your name, address or postcode",
    // Opened with no MP looked up in this browser: straight from a link, say.
    none: "Find your MP first.",
    // For a campaign staff haven't published a letter for yet.
    notOpen: "This campaign isn't set up properly yet.",
  },
  // The page between the form and sending: the letter exactly as it will go.
  preview: {
    title: "Check your letter",
    to: "To",
    edit: "Edit",
    consent: "Keep me in the loop about future campaigns by email. (You can unsubscribe at any time.)",
    replyNotice: "A copy of the letter and responses will be sent to PauseAI UK.",
    send: "Send email",
    networkError: "Network error - please try again.",
    // Opened with no letter in this browser: straight from a link, say.
    none: "You haven't written a letter yet.",
    backToForm: "Go back to campaign",
    // For a campaign with a second send (lib/campaigns/second-send.ts), until the day it goes: when to send the letter.
    secondSend: {
      legend: "⁂ When should we send it?",
      twice: (day: string, time: string) => `⁂ Now, and again at ${time} on ${day}`,
      once: "⁂ Just now",
      // Under the choices: why twice.
      why: (day: string, time: string) =>
        `⁂ MPs are about to leave for the Christmas holidays. We'll send your letter to your MP's office again at ${time} on ${day}, when they're back.`,
    },
  },
  // The page after sending, in place of the form.
  sent: {
    title: "Thank you!",
    body: (mpName: string) => `Your letter has been sent to ${mpName}.`,
    // In place of body, when the letter couldn't go at once: Gmail's limits, or Gmail down, so it goes within the hour.
    queued: (mpName: string) => `Your letter to ${mpName} is on its way, and will reach them within an hour.`,
    // In place of body, when the MP's address bounced before: it goes once staff fix it.
    waiting: (mpName: string) =>
      `Your letter to ${mpName} will go as soon as their email address works again. We're looking into it.`,
    // In place of body, when the send broke off before Gmail said whether it had gone: staff check, and send it if not.
    unconfirmed: (mpName: string) =>
      `We have your letter to ${mpName}, but couldn't confirm it was delivered. One of our team will check and make sure it reaches them. You don't need to do anything.`,
    // Under that, a paragraph of its own.
    more: "Please do ask your friends to write to their MPs too, or come along to a PauseAI event.",
    // Opened without having just sent one.
    none: "No letter has been sent recently.",
    // The second send, for a letter whose writer kept it: they can cancel it, and ask for it again, until it goes.
    secondSend: {
      scheduled: (day: string, time: string) => `⁂ Your second email is scheduled for ${time} on ${day}.`,
      cancel: "⁂ Cancel the second email",
      cancelled: "⁂ Your second email is cancelled.",
      again: (day: string, time: string) => `⁂ Schedule it again for ${time} on ${day}`,
      failed: "⁂ Something went wrong. Please try again.",
    },
    // Before PauseCon's lobby day, under the rest: come and lobby their MP in person (PauseConLobby).
    lobby: {
      heading: "⁂ Meet your MP in Parliament",
      line: "⁂ On Tuesday 2 March, come to PauseCon's lobby day and ask your MP, face to face, to back a pause.",
      signUp: "⁂ Sign up for the lobby day",
    },
  },
  // The line above the sender's copy of their letter, from the letters inbox, to their MP's proxy.
  letterCopy: (mpName: string) =>
    `This is a copy of your letter to ${mpName}. If you don't hear from them, you can follow up by replying to this email.`,
  // A campaign's second send of a letter (lib/letters/second-send.server.ts). Under staff's opening line, before the
  // letter quoted: when it was first sent, and by whom.
  secondSendQuote: (date: string, senderName: string) => `⁂ On ${date}, ${senderName} wrote:`,
  // The line above the sender's copy of the second send.
  secondSendCopy: (mpName: string) => `⁂ This is a copy of the second email of your letter to ${mpName}.`,
  // Our own short emails to the sender, in the thread of their copy, from the letters inbox as "PauseAI".
  notices: {
    // The letter, or a message they sent through their MP's proxy, bounced.
    bounced: (mpName: string) =>
      `Your message hasn't reached ${mpName}. Their office's email address isn't working. We're looking into it, and will send it again once it works.`,
    // It went again once the address worked.
    resent: (mpName: string) => `Your message has now been sent to ${mpName}.`,
    // It bounced, and RESEND_DAYS on the address still didn't work, so it never goes.
    notResent: (mpName: string) =>
      `We couldn't get a working email address for ${mpName} within a week, so we haven't sent your message. Try using https://www.writetothem.com/ to write to them instead.`,
    // To the MP's office, from the sender's proxy, in the thread of their reply, once it's waited a day:
    // the sender's address bounces, so we can't pass their reply on.
    office: (senderName: string) =>
      `We couldn't pass your reply on to ${senderName}. Their email address isn't working. If they get in touch with a working one, we'll send it to them then.`,
  },
  // The note on a copy of an MP's reply: to the sender, and to the shared inbox.
  forwardedReply: {
    toSender: (mpName: string) => `You've got a reply from ${mpName}. Here it is:`,
    toInbox: (mpName: string, senderName: string) =>
      `${mpName} replied to the letter that ${senderName} sent. Here is the response:`,
    // The sender wrote back to their MP, copying the letter's address.
    followUp: (senderName: string, mpName: string) =>
      `${senderName} wrote back to ${mpName} about their letter. Here is what they sent:`,
    // Under toInbox, when the sender wasn't sent a copy: the MP copied them in, or their address is blocked.
    senderCopied: (senderName: string) => `The MP copied ${senderName} in, so we didn't send them a copy.`,
    senderBlocked: (senderName: string) => `We couldn't send ${senderName} a copy, as their address is blocked.`,
  },
  // The bill's page, for an MP who signed ControlAI's letter to the PM
  // backing it (signedControlAiLetter(), above): the note above the form.
  sobelBill: {
    // The note, with a link to the letter in the middle.
    signedNote: {
      before: "Good news! Your MP is a public supporter of the Artificial Superintelligence Bill, they've signed the ",
      link: "ControlAI letter",
      after: ". Please still thank them for this, and encourage them to attend the debate of the Bill.",
    },
  },
  // Errors the server sends back to the form.
  errors: {
    missingFields: "All fields are required.",
    // A name too long, or with a character no name has, to go in the From line of the letter.
    checkName: "Sorry! Name too long, or has unsupported characters.",
    invalidEmail: "That email address doesn't look correct.",
    unknownCampaign: "Unknown campaign.",
    noRecipient: "We couldn't send the letter, because we don't have a valid email address for your MP.",
    testMpOnly: "You can only write to the test MP here.",
    alreadySent: "You've already written to your MP about this.",
    // The sender's email is one of ours: the letters inbox, a proxy, or the policy team's.
    ourAddress: "Please give your own email address, so your MP's reply can reach you.",
    failed: "Sorry! We failed to send the email, for technical reasons.",
  },
};

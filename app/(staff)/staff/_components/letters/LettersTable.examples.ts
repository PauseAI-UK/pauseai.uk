import { exampleCampaignRows as exampleCampaigns } from "@/lib/content/pauseai-uk/campaigns.examples";
import type { LetterSummary, PauseaiLetterDetails, SupporterLetterDetails } from "@/lib/letters/records.server";
import type { LettersSearch } from "@/lib/letters/list-search";

const [pm] = exampleCampaigns;

/** A letter to the test MP that bounced. */
export const exampleLetter: LetterSummary = {
  id: 1,
  campaign: pm.slug,
  campaignTitle: pm.title,
  status: "bounced",
  senderName: "Jane Smith",
  senderEmail: "jane@example.com",
  mpName: "Testy McTestface MP",
  politicianId: 3,
  isTest: true,
  constituency: "Testington",
  party: "Example Party",
  answer: null,
  ownWords: 0.18,
  backend: "postmark",
  createdAt: new Date("2026-10-12T09:00:00Z"),
  sentAt: new Date("2026-10-12T09:05:00Z"),
  repliedAt: null,
  autoRepliedAt: null,
  toCheck: false,
  supporterId: 7,
  events: [
    { at: new Date("2026-10-12T09:10:00Z"), status: "bounced", details: { type: "HardBounce" } },
    { at: new Date("2026-10-12T09:00:00Z"), status: "sending", details: {} },
  ],
};

/**
 * A supporter's letter, for its page: its subject, its MP's address, its
 * campaign making no ask, its send by Postmark recorded between the others,
 * and its copy in the mail of the policy inbox's members, as it went while
 * that was a Google Group, by Postmark's ID for the email.
 */
export const exampleSupporterLetterDetails: SupporterLetterDetails = {
  ...exampleLetter,
  kind: "supporter",
  subject: "Please back a pause on frontier AI",
  mpEmail: "testy.mctestface.mp@parliament.uk",
  campaignAsk: null,
  events: [
    exampleLetter.events[0],
    {
      at: new Date("2026-10-12T09:05:00Z"),
      status: "sent",
      details: { messageId: "0a1b2c3d-1111-2222-3333-444455556666" },
    },
    exampleLetter.events[1],
  ],
  gmail: {
    mailbox: "policy@pauseai.uk",
    search: "rfc822msgid:0a1b2c3d-1111-2222-3333-444455556666@mtasv.net",
    inPolicyGroup: true,
  },
  forwards: [],
  sent: null,
  messages: [],
  inGmail: null,
};

const LETTERS_INBOX = "fixture-letters@pauseai.uk";

/** The campaign's whole letter, as the form drafted it for Jane to the test MP, and as the letter keeps it. */
const PROXIED_DRAFT = `Dear Mr McTestface,

I'm a resident of Testshire and a supporter of PauseAI, a civic movement focused on averting the risks of superhuman AI. I am very concerned that AI development is racing ahead without adequate protection for the public.

Please could you add your name to PauseAI's open letter (attached) in support of frontier AI legislation?

I would also like you to arrange a short meeting with me to discuss this important matter.

Thank you for your consideration,

Jane Smith

1 High Street
Testville
ZZ9 9ZZ`;

/** What Jane sent: the request for a meeting cut, a paragraph of her own added, and a word changed. */
const PROXIED_SENT = PROXIED_DRAFT.replace(
  "I would also like you to arrange a short meeting with me to discuss this important matter.\n\n",
  "",
)
  .replace("I am very concerned", "I am deeply concerned")
  .replace(
    "Thank you for your consideration,",
    "My children ask me about AI every week, and I don't know what to tell them. I'd like to be able to tell them their MP is doing something about it.\n\nThank you for your consideration,",
  );

/**
 * A supporter's letter from the letters inbox: Jane added a paragraph of
 * her own and cut a sentence of the campaign's draft; the letter went from
 * her proxy and her copy from it to the MP's; the MP's office replied to
 * her proxy, relayed to her, and she answered, relayed to the office.
 */
export const exampleProxiedLetterDetails: SupporterLetterDetails = {
  ...exampleSupporterLetterDetails,
  status: "sent",
  backend: "gmail",
  repliedAt: new Date("2026-10-13T09:00:00Z"),
  gmail: { mailbox: LETTERS_INBOX, search: "rfc822msgid:letter-1@pauseai.uk" },
  inGmail: { account: LETTERS_INBOX, threadId: "thread-letter-1" },
  events: [
    {
      at: new Date("2026-10-13T10:00:00Z"),
      status: "relayed",
      details: {
        from: `"Jane Smith (via PauseAI)" <fixture-letters+jane.smith@pauseai.uk>`,
        to: "testy.mctestface.mp@parliament.uk",
      },
    },
    {
      at: new Date("2026-10-13T10:00:00Z"),
      status: "replied",
      details: { from: "jane@example.com", name: "Jane Smith", to: "fixture-letters+testy.mctestface.mp@pauseai.uk" },
    },
    {
      at: new Date("2026-10-13T09:00:00Z"),
      status: "relayed",
      details: {
        from: `"Testy McTestface MP (via PauseAI)" <fixture-letters+testy.mctestface.mp@pauseai.uk>`,
        to: "jane@example.com",
      },
    },
    {
      at: new Date("2026-10-13T09:00:00Z"),
      status: "replied",
      details: {
        from: "testy.mctestface.mp@parliament.uk",
        name: "Testy McTestface MP",
        to: "fixture-letters+jane.smith@pauseai.uk",
      },
    },
    {
      at: new Date("2026-10-12T09:05:00Z"),
      status: "copy_sent",
      details: {
        from: `"Jane Smith (via PauseAI)" <fixture-letters+jane.smith@pauseai.uk>`,
        to: `"Testy McTestface MP (via PauseAI)" <fixture-letters+testy.mctestface.mp@pauseai.uk>`,
        bcc: "jane@example.com",
      },
    },
    {
      at: new Date("2026-10-12T09:05:00Z"),
      status: "sent",
      details: {
        from: `"Jane Smith (via PauseAI)" <fixture-letters+jane.smith@pauseai.uk>`,
        to: "testy.mctestface.mp@parliament.uk",
      },
    },
  ],
  sent: { text: PROXIED_SENT, draft: PROXIED_DRAFT },
  messages: [
    {
      id: 1,
      at: new Date("2026-10-13T09:00:00Z"),
      fromName: "Testy McTestface MP",
      fromAddress: "testy.mctestface.mp@parliament.uk",
      fromUs: false,
      fromSupporter: false,
      auto: false,
      subject: "Re: Please back a pause on frontier AI",
      text: "Dear Jane,\n\nThank you for writing to me.\n\nTesty",
      quoted: "",
      // The office copied their caseworker in.
      cc: "Casey Worker <casey.worker@parliament.uk>",
      dealtBy: null,
      dealtAt: null,
      sentBy: null,
      unsureAnswerFrom: null,
    },
    {
      id: 2,
      at: new Date("2026-10-13T10:00:00Z"),
      fromName: "Jane Smith",
      fromAddress: "jane@example.com",
      fromUs: false,
      fromSupporter: true,
      auto: false,
      subject: "Re: Please back a pause on frontier AI",
      text: "Dear Mr McTestface,\n\nThank you. Could we meet?\n\nJane",
      quoted: "",
      cc: null,
      dealtBy: null,
      dealtAt: null,
      sentBy: null,
      unsureAnswerFrom: null,
    },
  ],
};

/** The same letter with only an office's acknowledgement, of four paragraphs, and Jane's out-of-office, of one. */
export const exampleAutoRepliedLetterDetails: SupporterLetterDetails = {
  ...exampleProxiedLetterDetails,
  messages: [
    {
      id: 3,
      at: new Date("2026-10-12T09:06:00Z"),
      fromName: "Testy McTestface MP",
      fromAddress: "testy.mctestface.mp@parliament.uk",
      fromUs: false,
      fromSupporter: false,
      auto: true,
      subject: "Automatic reply: Please back a pause on frontier AI",
      text: [
        "Thank you for contacting me. Please take this reply as confirmation that your email has been received.",
        "I receive a very large volume of correspondence, and priority is given to constituents.",
        "If your matter is urgent, please call my constituency office.",
        "For my surgeries, please see my website.",
      ].join("\n\n"),
      quoted: "",
      cc: null,
      dealtBy: null,
      dealtAt: null,
      sentBy: null,
      unsureAnswerFrom: null,
    },
    {
      id: 4,
      at: new Date("2026-10-12T09:07:00Z"),
      fromName: "Jane Smith",
      fromAddress: "jane@example.com",
      fromUs: false,
      fromSupporter: true,
      auto: true,
      subject: "Out of office",
      text: "I'm away until Monday.",
      quoted: "",
      cc: null,
      dealtBy: null,
      dealtAt: null,
      sentBy: null,
      unsureAnswerFrom: null,
    },
  ],
};

const LETTER_ADDRESS = "jane.smith.482913@letters.pauseai.uk";
const MP_ADDRESS = "testy.mctestface.mp@parliament.uk";

/**
 * A supporter's letter with replies: sent with the sender on Cc; an
 * automatic reply to the bounce address; the MP's reply, forwarded to the
 * shared inbox and the sender; and the sender's follow-up, to the shared
 * inbox only. Each reply records who it was to and what was done with it.
 */
export const exampleRepliedLetterDetails: SupporterLetterDetails = {
  ...exampleSupporterLetterDetails,
  status: "sent",
  repliedAt: new Date("2026-10-13T09:00:00Z"),
  autoRepliedAt: new Date("2026-10-12T09:06:00Z"),
  events: [
    {
      at: new Date("2026-10-14T09:00:00Z"),
      status: "replied",
      details: {
        from: "jane@example.com",
        name: "Jane Smith",
        to: `${MP_ADDRESS}, ${LETTER_ADDRESS}`,
        messageId: "<follow-up@example.com>",
        handling: [
          { outcome: "forwarded", to: "policy@pauseai.uk", reason: "policy_inbox", at: "2026-10-14T09:00:01Z" },
          { outcome: "not_forwarded", to: "jane@example.com", reason: "own_follow_up" },
        ],
      },
    },
    {
      at: new Date("2026-10-13T09:00:00Z"),
      status: "replied",
      details: {
        from: MP_ADDRESS,
        name: "Testy McTestface MP",
        to: LETTER_ADDRESS,
        cc: "caseworker@parliament.uk",
        replyTo: MP_ADDRESS,
        messageId: "<reply@parliament.uk>",
        handling: [
          { outcome: "forwarded", to: "policy@pauseai.uk", reason: "policy_inbox", at: "2026-10-13T09:00:01Z" },
          { outcome: "forwarded", to: "jane@example.com", reason: "sender", at: "2026-10-13T09:00:02Z" },
        ],
      },
    },
    {
      at: new Date("2026-10-12T09:06:00Z"),
      status: "auto_reply",
      details: {
        from: MP_ADDRESS,
        bounceId: 42,
        handling: [{ outcome: "not_forwarded", reason: "bounce_address" }],
      },
    },
    {
      at: new Date("2026-10-12T09:05:00Z"),
      status: "sent",
      details: {
        from: LETTER_ADDRESS,
        to: MP_ADDRESS,
        cc: "jane@example.com",
        messageId: "0a1b2c3d-1111-2222-3333-444455556666",
      },
    },
    { at: new Date("2026-10-12T09:00:00Z"), status: "sending", details: {} },
  ],
};

/**
 * The same letter as recorded before replies' handling was: what's known
 * of it is the forwards logged, one of them refused, as the address was
 * blocked.
 */
export const exampleOlderRepliedLetterDetails: SupporterLetterDetails = {
  ...exampleRepliedLetterDetails,
  events: exampleRepliedLetterDetails.events.map(({ details: { handling, ...details }, ...event }) => {
    void handling;
    return { ...event, details };
  }),
  forwards: [
    { at: new Date("2026-10-13T09:00:01Z"), address: "policy@pauseai.uk", outcome: "sent" },
    { at: new Date("2026-10-13T09:00:02Z"), address: "jane@example.com", outcome: "refused" },
    { at: new Date("2026-10-14T09:00:01Z"), address: "policy@pauseai.uk", outcome: "sent" },
  ],
};

/** One of PauseAI's letters, copied from Airtable, for its page: found in Gmail by its MP's address and when it went, in a mailbox we don't know. */
export const examplePauseaiLetterDetails: PauseaiLetterDetails = {
  kind: "pauseai",
  id: 21,
  status: "sent",
  skipReason: null,
  createdAt: new Date("2026-10-01T12:00:00Z"),
  sentAt: new Date("2026-10-01T12:00:00Z"),
  repliedAt: null,
  toCheck: false,
  mpName: "Polly Placeholder",
  politicianId: 1,
  mpEmail: "polly.placeholder.mp@parliament.uk",
  mailingId: 3,
  mailingAsk: null,
  mailing: "Edinburgh Conference Nov 26 Invitation",
  personalised: true,
  backend: "airtable",
  gmail: {
    mailbox: null,
    search: "to:polly.placeholder.mp@parliament.uk after:1759319700 before:1759320300",
  },
  events: [],
};

/** The letters page's filters and sort, all blank. */
export const emptyLettersSearch: LettersSearch = {
  tab: "",
  status: "",
  q: "",
  answered: "",
  campaign: [],
  flag: [],
  backend: [],
  sort: "",
  dir: "",
  page: "",
};

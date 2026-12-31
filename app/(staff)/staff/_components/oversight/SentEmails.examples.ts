import { staffHref } from "@/lib/staff-links";
import type { SentEmail } from "@/lib/oversight/sent-emails.server";

// Fake rows of the sent messages page, for its tests and the gallery.

const SENT_ROW: SentEmail = {
  id: 1,
  at: new Date("2026-11-04T10:50:00Z"),
  purpose: "letter",
  imported: false,
  address: "polly.placeholder.mp@parliament.uk",
  outcome: "sent",
  problem: null,
  provider: "gmail",
  fromAddress: "write.to+jane.smith@pauseai.uk",
  subject: "Request to support the bill",
  letterId: 7,
  letterHref: staffHref.supporterLetter(7),
  campaignHref: staffHref.campaign("support-sobel-bill"),
  mailingHref: null,
  to: { name: "Polly Placeholder", href: staffHref.politician(1) },
  from: { name: "Jane Smith", href: staffHref.supporter(5) },
};

/** Each kind of row: a letter; one bounced, with a supporter's name but no link; an imported mailing's; a sign-in; a text. */
export const exampleSentEmails: SentEmail[] = [
  SENT_ROW,
  {
    ...SENT_ROW,
    id: 2,
    outcome: "bounced",
    problem: "hard",
    provider: "postmark",
    from: { name: "Sam Brown", href: null },
  },
  {
    ...SENT_ROW,
    id: 3,
    at: new Date("2025-06-20T09:00:00Z"),
    purpose: "mailing",
    imported: true,
    fromAddress: "joseph@pauseai.info",
    letterHref: staffHref.mailingLetter(3, 9),
    campaignHref: null,
    mailingHref: staffHref.mailing(3),
    from: null,
  },
  {
    ...SENT_ROW,
    id: 4,
    purpose: "staff-login",
    address: "jo@pauseai.uk",
    fromAddress: "noreply@pauseai.uk",
    provider: "postmark",
    subject: "Confirm sign in",
    letterId: null,
    letterHref: null,
    campaignHref: null,
    mailingHref: null,
    to: null,
    from: null,
  },
  {
    ...SENT_ROW,
    id: 5,
    purpose: "broadcast",
    address: "+447700900123",
    fromAddress: "+447700900000",
    provider: "whatsapp",
    subject: null,
    letterId: null,
    letterHref: null,
    campaignHref: null,
    mailingHref: null,
    to: { name: "Jane Smith", href: staffHref.supporter(5) },
    from: null,
  },
];

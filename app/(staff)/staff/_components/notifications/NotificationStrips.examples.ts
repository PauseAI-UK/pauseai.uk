import { staffHref } from "@/lib/staff-links";
import type { NotificationStrip } from "@/lib/notifications/records.server";

/**
 * Replies on a mailing you and Sam watch, which you can stop watching; a
 * failed job the admin gets, notified about all of technical; news that's
 * Sam's, with Dismiss, listing the emails it's about in place of a button.
 */
export const exampleStrips: NotificationStrip[] = [
  {
    id: 1,
    title: 'Check "PauseCon doors" replies',
    detail: "Answer them, and record if they responded to the ask.",
    action: "See replies",
    href: `${staffHref.mailing(1)}?tab=look`,
    tone: "blue",
    yours: true,
    count: 2,
    people: [
      { email: "jo@pauseai.uk", why: "created" },
      { email: "sam@pauseai.uk", why: "scheduled" },
    ],
    news: false,
    watch: { about: { mailing: 1 }, watching: true },
  },
  {
    id: 2,
    title: "The import 'Luma events' failed",
    detail: "Fix the problem and get the run to work to clear this notification.",
    action: "See its runs",
    href: staffHref.scheduledJob("luma"),
    tone: "red",
    yours: false,
    count: 1,
    people: [{ email: "admin@pauseai.uk", why: "deals with", part: "admin/errors" }],
    news: false,
  },
  {
    id: 3,
    title: "Check MP emails not relayed from letters@pauseai.uk",
    detail: "Open each in Gmail and deal with it by hand: forward it, answer it, or leave it.",
    messages: [
      {
        words:
          'jane.smith@example.com, "Re: Please could we meet?": from neither the supporter nor their MP\'s office.',
        account: "letters@pauseai.uk",
        gmailMessageId: "1a25add89727680a",
      },
      {
        words: 'office@example.org, "Out of office": a bounce of nothing we sent.',
        account: "letters@pauseai.uk",
        gmailMessageId: "1a25add89727680b",
      },
    ],
    tone: "red",
    yours: false,
    count: 2,
    people: [{ email: "sam@pauseai.uk", why: "answered" }],
    news: true,
  },
];

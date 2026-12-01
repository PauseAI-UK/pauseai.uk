import type { NotificationStrip } from "@/lib/email/notify.server";

/** A held import, yours; a failed job, someone else's; news, with Dismiss. */
export const exampleStrips: NotificationStrip[] = [
  {
    id: 1,
    title: "Parliament would change 21 politicians",
    detail: "That's a lot of politicians, or someone's name has changed, so please check it, and apply or discard it.",
    action: "Review import",
    href: "/staff/scheduled-jobs/parliament",
    tone: "amber",
    whose: "yours",
    news: false,
  },
  {
    id: 2,
    title: "The import 'Luma events' failed",
    detail: "Fix the problem and get the run to work to clear this notification.",
    action: "See its runs",
    href: "/staff/scheduled-jobs/luma",
    tone: "red",
    whose: "others",
    news: false,
  },
  {
    id: 3,
    title: "2 MP emails in letters@pauseai.uk not relayed",
    detail: "Open each in Gmail and deal with it by hand: forward it, answer it, or leave it.",
    action: "See emails",
    href: "/staff/scheduled-jobs/gmail",
    tone: "green",
    whose: "others",
    news: true,
  },
];

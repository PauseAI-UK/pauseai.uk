import type { NotificationStrip } from "@/lib/email/notify.server";

/** Replies on a mailing you and Sam watch, which you can stop watching; a failed job the admin gets, notified about all of technical; news that's Sam's, with Dismiss. */
export const exampleStrips: NotificationStrip[] = [
  {
    id: 1,
    title: 'Check "PauseCon doors" replies',
    detail: "Answer them, and record if they responded to the ask.",
    action: "See replies",
    href: "/staff/politicians/mailings/1?tab=look",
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
    href: "/staff/admin/scheduled-jobs/luma",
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
    action: "See emails",
    href: "/staff/admin/scheduled-jobs/gmail",
    tone: "red",
    yours: false,
    count: 2,
    people: [{ email: "sam@pauseai.uk", why: "answered" }],
    news: true,
  },
];

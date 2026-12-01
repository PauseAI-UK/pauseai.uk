import type { NotificationStrip } from "@/lib/email/notify.server";

/** Replies on a mailing you and Sam watch; a failed job, anyone's; news, with Dismiss. */
export const exampleStrips: NotificationStrip[] = [
  {
    id: 1,
    title: '2 replies to "PauseCon doors" to check',
    detail: "Answer them, and record if they responded to the ask.",
    action: "See replies",
    href: "/staff/mailings/1?tab=look",
    tone: "amber",
    yours: true,
    count: 2,
    people: [
      { name: "Jo", you: true, why: "created" },
      { name: "Sam", you: false, why: "scheduled" },
    ],
    news: false,
  },
  {
    id: 2,
    title: "The import 'Luma events' failed",
    detail: "Fix the problem and get the run to work to clear this notification.",
    action: "See its runs",
    href: "/staff/scheduled-jobs/luma",
    tone: "red",
    yours: false,
    count: 1,
    people: [],
    news: false,
  },
  {
    id: 3,
    title: "2 MP emails in letters@pauseai.uk not relayed",
    detail: "Open each in Gmail and deal with it by hand: forward it, answer it, or leave it.",
    action: "See emails",
    href: "/staff/scheduled-jobs/gmail",
    tone: "green",
    yours: false,
    count: 1,
    people: [{ name: "Sam", you: false, why: "answered" }],
    news: true,
  },
];

import type { StaffPageId } from "@/lib/staff-sections";

// Every kind of notification, and what's the same for each one of it: its
// category, whether it's a to do or news, its strip's colour, whether it
// must reach whoever deals with its category, and the page it shows on. The rest is the feature's that opens it: its words, and
// whether it's still true (OpenKind in notify.server.ts). Declared here, below
// every feature, so the sidebar can count them without reaching any.

/** A page a notification waits on: one in the sidebar's sections, or your own account's. */
export type NotificationPage = StaffPageId | "me";

/** The categories staff deal with. */
type NotificationCategory = "broadcasts" | "supporters" | "letters" | "press" | "events" | "technical";

export type NotificationKind = {
  category: NotificationCategory;
  /** A to do needs someone to act, and ends when that's done; news says something happened. */
  sort: "to do" | "news";
  /**
   * Its strip's colour, by how much it matters: red for something broken
   * or stopped, amber for something to decide or look into, blue for
   * something to check, as a reply to check is. None has an icon, as the
   * title says what it is.
   */
  tone: "red" | "amber" | "blue";
  mustReach: boolean;
  page: NotificationPage;
  /** The fact that says how many things one counts in the sidebar, where it's more than one. */
  counts?: "replies" | "finds" | "messages";
};

export const NOTIFICATION_KINDS = {
  /** A politician in office whose address is blocked, so nothing reaches them until it's changed or unblocked. */
  "address-blocked": { category: "letters", sort: "to do", tone: "red", mustReach: true, page: "mpEmails" },
  /** Politicians' replies to a mailing waiting for staff to answer them, or say there's nothing to do. */
  "mailing-replies": {
    category: "letters",
    sort: "to do",
    tone: "blue",
    mustReach: false,
    page: "mailings",
    counts: "replies",
  },
  /** Replies to a broadcast, by email or text, waiting for staff to answer them, or say there's nothing to do. */
  "broadcast-replies": {
    category: "broadcasts",
    sort: "to do",
    tone: "blue",
    mustReach: false,
    page: "broadcasts",
    counts: "replies",
  },
  /** Mail in the letters inbox a read of Gmail couldn't account for, for staff to deal with by hand. */
  "letters-not-understood": {
    category: "letters",
    sort: "news",
    tone: "red",
    mustReach: false,
    page: "emails",
    counts: "messages",
  },
  /** An event of ours the Luma import couldn't tell how to tag, for someone to tag on Luma. */
  "event-untagged": { category: "events", sort: "to do", tone: "blue", mustReach: false, page: "events" },
  /** The press survey's finds waiting for staff to judge. */
  "press-finds": { category: "press", sort: "to do", tone: "blue", mustReach: false, page: "press", counts: "finds" },
  /** A body's import of its members held for staff to apply or discard. */
  "import-held": { category: "letters", sort: "to do", tone: "amber", mustReach: false, page: "import" },
  /** A scheduled job's newest run failed. */
  "job-failed": { category: "technical", sort: "to do", tone: "red", mustReach: true, page: "import" },
  /** A scheduled job's newest run reported problems the run before didn't. */
  "job-problems": { category: "technical", sort: "to do", tone: "amber", mustReach: false, page: "import" },
  /** Google disconnected the letters or policy inbox's Gmail: letters wait till someone logs in as it and connects it. */
  "inbox-disconnected": { category: "technical", sort: "to do", tone: "red", mustReach: true, page: "import" },
  /** Google disconnected a staff member's Gmail, so what sends from it waits till they connect it again. */
  "gmail-disconnected": { category: "technical", sort: "to do", tone: "amber", mustReach: false, page: "me" },
} as const satisfies Record<string, NotificationKind>;

export type NotificationKindName = keyof typeof NOTIFICATION_KINDS;

/** How many notifications wait on a page: those that are yours, and everyone else's. */
export type Waiting = { yours: number; others: number };

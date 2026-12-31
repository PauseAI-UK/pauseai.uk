import { STAFF_PARTS, type StaffPartId } from "@/lib/staff-sections";

// Every kind of notification, and what's the same for each one of it: the
// part of the staff site it belongs to, whether it's a to do or news, its
// strip's colour, and what it counts. The rest is the feature's that opens
// it: its words, and whether it's still true (OpenKind in notify.server.ts).
// Declared here, below every feature, so the sidebar can count them without
// reaching any.

/**
 * Where a notification belongs: a part of the staff site, whose page its
 * strip shows on, and whose people it's for (lib/accounts/deals-with.server.ts);
 * or, for one only ever its owner's, your own account's page.
 */
export type NotificationPart = StaffPartId | "me";

export type NotificationKind = {
  part: NotificationPart;
  /** A to do needs someone to act, and ends when that's done; news says something happened. */
  sort: "to do" | "news";
  /**
   * Its strip's colour, by how much it matters: red for something broken
   * or stopped, amber for something to decide or look into, blue for
   * something to check, as a reply to check is. None has an icon, as the
   * title says what it is.
   */
  tone: "red" | "amber" | "blue";
  /** The fact that says how many things one counts in the sidebar, where it's more than one. */
  counts?: "replies" | "finds" | "messages" | "people";
  /**
   * Whether one is about a mailing, campaign, broadcast or conference, so it's for those watching
   * it too, not only whoever chose All for its part (notify.server.ts, WHO);
   * one about a blocked address, for those watching a mailing or campaign
   * with letters held for it.
   */
  watched?: true;
  /**
   * Where its strip shows (NotificationStrips), drawn by the staff page's
   * frame (Page): at the top of its part's list, unless it's "listed", for a kind
   * whose page lists them itself, so it shows none; with "record too", on
   * the page of what it's about as well, such as a conference's, where its
   * button leads somewhere that page doesn't.
   */
  strip?: "listed" | "record too";
};

export const NOTIFICATION_KINDS = {
  /** A politician in office whose address is blocked, so nothing reaches them until it's changed or unblocked. */
  "address-blocked": {
    sort: "to do",
    tone: "red",
    part: "politicians/addresses-to-fix",
    watched: true,
  },
  /** Politicians' replies to a mailing waiting for staff to answer them, or say there's nothing to do. */
  "mailing-replies": {
    sort: "to do",
    tone: "blue",
    part: "politicians/mailings",
    counts: "replies",
    watched: true,
  },
  /** Politicians' replies to a campaign's letters waiting for staff to record their answer, or say there's nothing to do. */
  "campaign-replies": {
    sort: "to do",
    tone: "blue",
    part: "supporters/campaigns",
    counts: "replies",
    watched: true,
  },
  /** Replies to a broadcast, by email or text, waiting for staff to answer them, or say there's nothing to do. */
  "broadcast-replies": {
    sort: "to do",
    tone: "blue",
    part: "supporters/broadcasts",
    counts: "replies",
    watched: true,
  },
  /** Mail in the letters inbox a read of Gmail couldn't account for, for staff to deal with by hand. */
  "letters-not-understood": {
    sort: "news",
    tone: "red",
    part: "politicians/correspondence",
    counts: "messages",
  },
  /** An event of ours the Luma import couldn't tell how to tag, for someone to tag on Luma. */
  "event-untagged": { sort: "to do", tone: "blue", part: "outreach/events" },
  /** People waiting for staff to decide their place at one of a conference's events. */
  "conference-waiting": {
    sort: "to do",
    tone: "blue",
    part: "outreach/conferences",
    counts: "people",
    watched: true,
    strip: "record too",
  },
  /** A text's new words sent to WhatsApp for approval: open till WhatsApp decides. */
  "template-submitted": {
    sort: "news",
    tone: "blue",
    part: "supporters/broadcasts",
    watched: true,
  },
  /** WhatsApp approved a template: open while a draft on it waits to be scheduled. */
  "template-approved": {
    sort: "news",
    tone: "blue",
    part: "supporters/broadcasts",
    watched: true,
  },
  /** WhatsApp rejected a template: open till it's sent again, or deleted. */
  "template-rejected": {
    sort: "news",
    tone: "red",
    part: "supporters/broadcasts",
    watched: true,
  },
  /** WhatsApp paused or disabled a template for its quality, stopping the texts on it: open till it allows it again. */
  "template-stopped": {
    sort: "news",
    tone: "red",
    part: "supporters/broadcasts",
    watched: true,
  },
  /** WhatsApp's quality score for a template dropped, a warning before it pauses it: open till it's high again. */
  "template-quality": {
    sort: "news",
    tone: "amber",
    part: "supporters/broadcasts",
    watched: true,
  },
  /** A broadcast that was due waits, or its sender keeps holding it back: open till it sends or stops. */
  "broadcast-waiting": {
    sort: "news",
    tone: "amber",
    part: "supporters/broadcasts",
    watched: true,
  },
  /** A broadcast that stopped before everyone got it. */
  "broadcast-gave-up": {
    sort: "news",
    tone: "red",
    part: "supporters/broadcasts",
    watched: true,
  },
  /** Something WhatsApp says of our number's quality or limit, a template's quality, or our account. */
  "whatsapp-alert": { sort: "news", tone: "amber", part: "supporters/broadcasts" },
  /** Mail in a shared mailbox that matches no politician or thread, for staff to deal with in Gmail. */
  "unmatched-mail": {
    sort: "news",
    tone: "blue",
    part: "politicians/correspondence",
    counts: "messages",
  },
  /** An error seen on the site, open till an admin marks it done. Its page lists them. */
  "error-seen": { sort: "to do", tone: "red", part: "admin/errors", strip: "listed" },
  /**
   * Everyone in the waiting room's To check, counted: held, or let in or
   * stray with a message waiting. Its page lists them.
   */
  "waiting-room": {
    sort: "to do",
    tone: "blue",
    part: "supporters/waiting-room",
    counts: "people",
    strip: "listed",
  },
  /** The press survey's finds waiting for staff to judge. Its page lists them. */
  "press-finds": {
    sort: "to do",
    tone: "blue",
    part: "outreach/press",
    counts: "finds",
    strip: "listed",
  },
  /** A body's import of its members held for staff to apply or discard. */
  "import-held": { sort: "to do", tone: "amber", part: "admin/scheduled-jobs" },
  /** A scheduled job's newest run failed. */
  "job-failed": { sort: "to do", tone: "red", part: "admin/scheduled-jobs" },
  /** A scheduled job's newest run reported problems the run before didn't. */
  "job-problems": { sort: "to do", tone: "amber", part: "admin/scheduled-jobs" },
  /** Google disconnected the letters or policy inbox's Gmail: letters wait till someone logs in as it and connects it. */
  "inbox-disconnected": { sort: "to do", tone: "red", part: "admin/scheduled-jobs" },
  /**
   * Google disconnected a staff member's Gmail, so what sends from it waits
   * till they connect it again. Their own page's Gmail card says so.
   */
  "gmail-disconnected": { sort: "to do", tone: "amber", part: "me", strip: "listed" },
} as const satisfies Record<string, NotificationKind>;

export type NotificationKindName = keyof typeof NOTIFICATION_KINDS;

/** The kinds whose strips show at the top of `part`'s list (NotificationKind's `strip`). */
export type StripKindOn<Part extends NotificationPart> = {
  [Kind in NotificationKindName]: (typeof NOTIFICATION_KINDS)[Kind] extends { strip: "listed" }
    ? never
    : (typeof NOTIFICATION_KINDS)[Kind] extends { part: Part }
      ? Kind
      : never;
}[NotificationKindName];

/** The kinds whose strips show on the page of what they're about too. */
export type RecordStripKind = {
  [Kind in NotificationKindName]: (typeof NOTIFICATION_KINDS)[Kind] extends { strip: "record too" } ? Kind : never;
}[NotificationKindName];

/** How many notifications wait in a part: those that are yours, and everyone else's. */
export type Waiting = { yours: number; others: number };

/** A part with notifications: one someone can choose All for. */
export type NotificationPartId = Exclude<(typeof NOTIFICATION_KINDS)[NotificationKindName]["part"], "me">;

/** The parts with notifications, in the sidebar's order. */
export const NOTIFICATION_PARTS = STAFF_PARTS.filter((part) =>
  Object.values(NOTIFICATION_KINDS).some((kind: NotificationKind) => kind.part === part),
) as NotificationPartId[];

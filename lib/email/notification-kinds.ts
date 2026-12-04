import { staffPagePermission, type StaffPageId } from "@/lib/staff-sections";

// Every kind of notification, and what's the same for each one of it: its
// categories, whether it's a to do or news, its strip's colour, and the page
// it shows on. The rest is the feature's that opens it: its words, and
// whether it's still true (OpenKind in notify.server.ts). Declared here, below
// every feature, so the sidebar can count them without reaching any.

/** A page a notification waits on: one in the sidebar's sections, or your own account's. */
export type NotificationPage = StaffPageId | "me";

/**
 * The categories staff deal with, the parts of the site on Your account, in
 * the order it lists them: their pages' order in the sidebar
 * (lib/staff-sections.ts), technical things last. Migration 0179 holds
 * deals_with and not_emailed to the same list.
 */
export const NOTIFICATION_CATEGORIES = [
  "campaigns",
  "broadcasts",
  "waiting-room",
  "mailings",
  "events",
  "press",
  "technical",
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export type NotificationKind = {
  page: NotificationPage;
  /**
   * The categories it's in: one; none, only for one on your own account's
   * page, which is only ever its owner's (Declared); or, for one about a
   * blocked address, campaigns and mailings, of which each notification is
   * in those whose letters are held for the address, or both where none are
   * (notify.server.ts, PARTS).
   */
  categories: readonly NotificationCategory[];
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
   * it too, not only whoever's notified about all of its categories
   * (notify.server.ts, WHO).
   */
  watched?: true;
  /**
   * Where its strip shows (NotificationStrips), drawn by the staff page's
   * frame (Page): at the top of its page, unless it's "listed", for a kind
   * whose page lists them itself, so it shows none; with "record too", on
   * the page of what it's about as well, such as a conference's, where its
   * button leads somewhere that page doesn't.
   */
  strip?: "listed" | "record too";
};

/** A kind as it's declared: in a category at least, but on your own account's page, where it's in none. */
type Declared = NotificationKind &
  (
    | { page: "me"; categories: readonly [] }
    | { page: StaffPageId; categories: readonly [NotificationCategory, ...NotificationCategory[]] }
  );

export const NOTIFICATION_KINDS = {
  /** A politician in office whose address is blocked, so nothing reaches them until it's changed or unblocked. */
  "address-blocked": {
    categories: ["campaigns", "mailings"],
    sort: "to do",
    tone: "red",
    page: "mpEmails",
    watched: true,
  },
  /** Politicians' replies to a mailing waiting for staff to answer them, or say there's nothing to do. */
  "mailing-replies": {
    categories: ["mailings"],
    sort: "to do",
    tone: "blue",
    page: "mailings",
    counts: "replies",
    watched: true,
  },
  /** Politicians' replies to a campaign's letters waiting for staff to record their answer, or say there's nothing to do. */
  "campaign-replies": {
    categories: ["campaigns"],
    sort: "to do",
    tone: "blue",
    page: "campaigns",
    counts: "replies",
    watched: true,
  },
  /** Replies to a broadcast, by email or text, waiting for staff to answer them, or say there's nothing to do. */
  "broadcast-replies": {
    categories: ["broadcasts"],
    sort: "to do",
    tone: "blue",
    page: "broadcasts",
    counts: "replies",
    watched: true,
  },
  /** Mail in the letters inbox a read of Gmail couldn't account for, for staff to deal with by hand. */
  "letters-not-understood": {
    categories: ["technical"],
    sort: "news",
    tone: "red",
    page: "emails",
    counts: "messages",
  },
  /** An event of ours the Luma import couldn't tell how to tag, for someone to tag on Luma. */
  "event-untagged": { categories: ["events"], sort: "to do", tone: "blue", page: "events" },
  /** People waiting for staff to decide their place at one of a conference's events. */
  "conference-waiting": {
    categories: ["events"],
    sort: "to do",
    tone: "blue",
    page: "conferences",
    counts: "people",
    watched: true,
    strip: "record too",
  },
  /** A text's new words sent to WhatsApp for approval: open till WhatsApp decides. */
  "template-submitted": {
    categories: ["broadcasts"],
    sort: "news",
    tone: "blue",
    page: "broadcasts",
    watched: true,
  },
  /** WhatsApp approved a template: open while a draft on it waits to be scheduled. */
  "template-approved": {
    categories: ["broadcasts"],
    sort: "news",
    tone: "blue",
    page: "broadcasts",
    watched: true,
  },
  /** WhatsApp rejected a template: open till it's sent again, or deleted. */
  "template-rejected": {
    categories: ["broadcasts"],
    sort: "news",
    tone: "red",
    page: "broadcasts",
    watched: true,
  },
  /** WhatsApp paused or disabled a template for its quality, stopping the texts on it: open till it allows it again. */
  "template-stopped": {
    categories: ["broadcasts"],
    sort: "news",
    tone: "red",
    page: "broadcasts",
    watched: true,
  },
  /** WhatsApp's quality score for a template dropped, a warning before it pauses it: open till it's high again. */
  "template-quality": {
    categories: ["broadcasts"],
    sort: "news",
    tone: "amber",
    page: "broadcasts",
    watched: true,
  },
  /** A broadcast that was due waits, or its sender keeps holding it back: open till it sends or stops. */
  "broadcast-waiting": {
    categories: ["broadcasts"],
    sort: "news",
    tone: "amber",
    page: "broadcasts",
    watched: true,
  },
  /** A broadcast that stopped before everyone got it. */
  "broadcast-gave-up": {
    categories: ["broadcasts"],
    sort: "news",
    tone: "red",
    page: "broadcasts",
    watched: true,
  },
  /** Something WhatsApp says of our number's quality or limit, a template's quality, or our account. */
  "whatsapp-alert": { categories: ["broadcasts"], sort: "news", tone: "amber", page: "broadcasts" },
  /** Mail in a shared mailbox that matches no politician or thread, for staff to deal with in Gmail. */
  "unmatched-mail": {
    categories: ["technical"],
    sort: "news",
    tone: "blue",
    page: "emails",
    counts: "messages",
  },
  /** An error seen on the site, open till an admin marks it done. Its page lists them. */
  "error-seen": { categories: ["technical"], sort: "to do", tone: "red", page: "errors", strip: "listed" },
  /**
   * Everyone in the waiting room's To check, counted: held, or let in or
   * stray with a message waiting. Its page lists them.
   */
  "waiting-room": {
    categories: ["waiting-room"],
    sort: "to do",
    tone: "blue",
    page: "waitingRoom",
    counts: "people",
    strip: "listed",
  },
  /** The press survey's finds waiting for staff to judge. Its page lists them. */
  "press-finds": {
    categories: ["press"],
    sort: "to do",
    tone: "blue",
    page: "press",
    counts: "finds",
    strip: "listed",
  },
  /** A body's import of its members held for staff to apply or discard. */
  "import-held": { categories: ["technical"], sort: "to do", tone: "amber", page: "import" },
  /** A scheduled job's newest run failed. */
  "job-failed": { categories: ["technical"], sort: "to do", tone: "red", page: "import" },
  /** A scheduled job's newest run reported problems the run before didn't. */
  "job-problems": { categories: ["technical"], sort: "to do", tone: "amber", page: "import" },
  /** Google disconnected the letters or policy inbox's Gmail: letters wait till someone logs in as it and connects it. */
  "inbox-disconnected": { categories: ["technical"], sort: "to do", tone: "red", page: "import" },
  /**
   * Google disconnected a staff member's Gmail, so what sends from it waits
   * till they connect it again. Their own page's Gmail card says so.
   */
  "gmail-disconnected": { categories: [], sort: "to do", tone: "amber", page: "me", strip: "listed" },
} as const satisfies Record<string, Declared>;

export type NotificationKindName = keyof typeof NOTIFICATION_KINDS;

/** The kinds whose strips show at the top of `page` (NotificationKind's `strip`). */
export type StripKindOn<Page extends NotificationPage> = {
  [Kind in NotificationKindName]: (typeof NOTIFICATION_KINDS)[Kind] extends { strip: "listed" }
    ? never
    : (typeof NOTIFICATION_KINDS)[Kind] extends { page: Page }
      ? Kind
      : never;
}[NotificationKindName];

/** The kinds whose strips show on the page of what they're about too. */
export type RecordStripKind = {
  [Kind in NotificationKindName]: (typeof NOTIFICATION_KINDS)[Kind] extends { strip: "record too" } ? Kind : never;
}[NotificationKindName];

/** How many notifications wait on a page: those that are yours, and everyone else's. */
export type Waiting = { yours: number; others: number };

/**
 * The permission the page of `kind` needs: none, one, or "own" for your own
 * account's page, which only its owner opens.
 */
export function kindPermission(kind: NotificationKindName): ReturnType<typeof staffPagePermission> | "own" {
  const { page }: NotificationKind = NOTIFICATION_KINDS[kind];
  return page === "me" ? "own" : staffPagePermission(page);
}

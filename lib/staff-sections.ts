import type { Permission } from "@/lib/accounts/permissions";

// The staff interface's pages, in sections, for the navigation. A page with
// a permission shows only to those who have it, and requires it
// (requireStaff(permission)), as do the pages under it: a supporter's page
// is under Supporters, a letter's under Campaigns. A section shows the pages
// you can open, and hides when there are none.
// tests/checks/staff-auth.test.ts checks every page asks for what its place
// here says.

export type StaffPageId =
  | "supporters"
  | "broadcasts"
  | "signupUpload"
  | "waitingRoom"
  | "campaigns"
  | "events"
  | "conferences"
  | "press"
  | "supporterEmails"
  | "politicians"
  | "asks"
  | "mailings"
  | "emails"
  | "mpEmails"
  | "import"
  | "accounts"
  | "changes"
  | "sentEmails"
  | "errors";
export type StaffSectionId = "supporters" | "events" | "politicians" | "admin";

/**
 * A page in the navigation: which, where, and the permission it needs. The
 * paths `under` it too, besides its own: pages that belong with it but live
 * elsewhere. `added`, the day a page went live (as 2026-11-13), so for its first days
 * it's new even to an account seeing the navigation for the first time
 * (lib/accounts/nav-seen.server.ts).
 */
export type StaffPageLink = {
  id: StaffPageId;
  href: string;
  permission?: Permission;
  under?: string[];
  added?: string;
};

export type StaffSection = { id: StaffSectionId; pages: StaffPageLink[] };

const STAFF_SECTIONS: readonly StaffSection[] = [
  {
    id: "supporters",
    pages: [
      // A supporter's letters are a page of the supporter's.
      { id: "supporters", href: "/staff/supporters", permission: "supporters", under: ["/staff/letters/supporter"] },
      // A letter's page stays at /staff/letters/[id], and shows in Campaigns.
      { id: "campaigns", href: "/staff/campaigns", permission: "supporters", under: ["/staff/letters"] },
      { id: "broadcasts", href: "/staff/broadcasts", permission: "supporters" },
      { id: "supporterEmails", href: "/staff/supporters/blocked-addresses", permission: "supporters" },
      { id: "signupUpload", href: "/staff/supporters/import", permission: "supporters" },
      { id: "waitingRoom", href: "/staff/supporters/waiting-room", permission: "supporters", added: "2026-11-27" },
    ],
  },
  {
    id: "politicians",
    pages: [
      { id: "politicians", href: "/staff/politicians" },
      { id: "asks", href: "/staff/asks" },
      { id: "mailings", href: "/staff/mailings" },
      { id: "emails", href: "/staff/emails", under: ["/staff/one-off"] },
      { id: "mpEmails", href: "/staff/politicians/addresses-to-fix" },
    ],
  },
  {
    id: "events",
    // Our events and who owns each, our conferences and their events, and our press coverage and the press
    // survey's finds: no one's personal details, so open to all staff.
    pages: [
      { id: "events", href: "/staff/events" },
      { id: "conferences", href: "/staff/conferences", added: "2026-12-03" },
      { id: "press", href: "/staff/press", added: "2026-11-25" },
    ],
  },
  {
    id: "admin",
    pages: [
      { id: "import", href: "/staff/scheduled-jobs" },
      { id: "sentEmails", href: "/staff/sent-emails", permission: "admin" },
      { id: "changes", href: "/staff/audit-log", permission: "admin" },
      { id: "errors", href: "/staff/errors", permission: "admin" },
      { id: "accounts", href: "/staff/accounts", permission: "admin" },
    ],
  },
];

/** The sections a staff member with `permissions` sees, each with only the pages they can open. */
export function sectionsFor(permissions: readonly Permission[]): StaffSection[] {
  return STAFF_SECTIONS.map((section) => ({
    ...section,
    pages: section.pages.filter((page) => !page.permission || permissions.includes(page.permission)),
  })).filter((section) => section.pages.length > 0);
}

/** The IDs of the pages a staff member with `permissions` can open. */
export function pagesFor(permissions: readonly Permission[]): StaffPageId[] {
  return sectionsFor(permissions).flatMap((section) => section.pages.map((page) => page.id));
}

/**
 * The page in the navigation a path is, or is under: the one with the
 * longest whole-segment prefix of it, its href or one it has `under` it. So
 * /staff/supporters/7 is under Supporters, /staff/supporters/blocked-addresses
 * is its own page, and /staff/letters/supporter/7 is under Supporters too.
 */
export function staffPageOf(path: string): StaffPageLink | undefined {
  const within = (prefix: string) => (path === prefix || path.startsWith(`${prefix}/`) ? prefix.length : 0);
  return STAFF_SECTIONS.flatMap((section) => section.pages)
    .map((page) => ({ page, length: Math.max(...[page.href, ...(page.under ?? [])].map(within)) }))
    .filter(({ length }) => length > 0)
    .sort((a, b) => b.length - a.length)[0]?.page;
}

/** Where a page in the navigation is. */
export function staffPageHref(id: StaffPageId): string {
  return STAFF_SECTIONS.flatMap((section) => section.pages).find((page) => page.id === id)!.href;
}

/** The permission a page in the navigation needs, if any. */
export function staffPagePermission(id: StaffPageId): Permission | undefined {
  return STAFF_SECTIONS.flatMap((section) => section.pages).find((page) => page.id === id)!.permission;
}

/** The day a page went live, if its entry says. */
export function staffPageAdded(id: StaffPageId): string | undefined {
  return STAFF_SECTIONS.flatMap((section) => section.pages).find((page) => page.id === id)!.added;
}

/** How long a page shows as new after someone first saw it. */
export const NEW_FOR_DAYS = 3;

// The staff site's one tree: four sections, each with a few parts. Sections
// are the sidebar's headings and parts its links; every page's address
// starts /staff/<section>/<part>/, the part's ID, so a part holds its list
// and every page reached from it, such as a campaign's page and its letters;
// every page, download and button names its part when it checks who is
// logged in (requireStaff()); an admin ticks sections and parts for each
// person, and a tick opens what it names (canOpen()); and each kind of
// notification belongs to a part (lib/email/notification-kinds.ts). The
// dashboard and Your account are outside the tree.
// tests/checks/staff-auth.test.ts checks every page names its folder's part.

/**
 * Each section's parts, in the sidebar's order. A part's `added`, the day it went live (as
 * 2026-11-13), so for its first days it's new even to an account seeing the
 * sidebar for the first time (lib/accounts/nav-seen.server.ts).
 */
const TREE = {
  supporters: [
    { part: "people" },
    { part: "campaigns" },
    { part: "broadcasts" },
    { part: "blocked-addresses" },
    { part: "import-sign-ups" },
    { part: "waiting-room", added: "2026-11-27" },
  ],
  politicians: [
    { part: "people" },
    { part: "asks" },
    { part: "mailings" },
    { part: "correspondence" },
    { part: "addresses-to-fix" },
  ],
  outreach: [{ part: "events" }, { part: "conferences", added: "2026-12-03" }, { part: "press", added: "2026-11-25" }],
  admin: [
    { part: "scheduled-jobs" },
    { part: "sent-emails" },
    { part: "audit-log" },
    { part: "errors" },
    { part: "keys", added: "2026-12-14" },
    { part: "accounts" },
  ],
} as const satisfies Record<string, readonly { part: string; added?: string }[]>;

export type StaffSectionId = keyof typeof TREE;

/** The sections, in the sidebar's order. */
export const STAFF_SECTIONS = Object.keys(TREE) as StaffSectionId[];

/** A part, as `section/part`: its ID, and its address after /staff/. */
export type StaffPartId = {
  [Section in StaffSectionId]: `${Section}/${(typeof TREE)[Section][number]["part"]}`;
}[StaffSectionId];

/** What a page names as its place when it checks who is logged in: a part, or one of the two pages outside the tree. */
export type StaffPlace = StaffPartId | "dashboard" | "me";

/**
 * What an admin ticks for someone (staff_permissions.permissions): a section,
 * which opens every part in it, a part added later too; or a part.
 */
export type Permission = StaffSectionId | StaffPartId;

/** The part whose people are the admins: whoever can open it adds accounts and sets what each can open. */
export const ADMIN_PART: StaffPartId = "admin/accounts";

export type StaffPart = { id: StaffPartId; href: string; added?: string };

export type StaffSection = { id: StaffSectionId; parts: StaffPart[] };

const SECTIONS: readonly StaffSection[] = STAFF_SECTIONS.map((id) => ({
  id,
  parts: TREE[id].map(({ part, ...rest }) => ({
    id: `${id}/${part}` as StaffPartId,
    href: `/staff/${id}/${part}`,
    ...rest,
  })),
}));

/** The tree: each section with its parts, in the sidebar's order. */
export const STAFF_TREE = SECTIONS;

const PARTS: readonly StaffPart[] = SECTIONS.flatMap((section) => section.parts);

/** Every part, in the sidebar's order. */
export const STAFF_PARTS: readonly StaffPartId[] = PARTS.map((part) => part.id);

/** Event `id`'s staff page, which its name leads to wherever staff see it. */
export function eventHref(id: string): string {
  return `${partOf("outreach/events").href}/${encodeURIComponent(id)}`;
}

/** Whether someone with `permissions` can open `part`: its section is ticked for them, or it is. */
export function canOpen(permissions: readonly Permission[], part: StaffPartId): boolean {
  return permissions.includes(part) || permissions.includes(sectionOf(part));
}

/**
 * canOpen() in SQL: whether the ticks in the text[] column `permissions`
 * open the part the text expression `part` names. Every query that asks who
 * can open a part asks this.
 */
export function canOpenSql(permissions: string, part: string): string {
  return `(${permissions} && ARRAY[${part}, split_part(${part}, '/', 1)]::text[])`;
}

/** Whether someone with `permissions` is an admin: they can open ADMIN_PART. */
export const isAdmin = (permissions: readonly Permission[]) => canOpen(permissions, ADMIN_PART);

/** Every section and part, as Permissions, in the sidebar's order: each section, then its parts. */
export const EVERY_PERMISSION: readonly Permission[] = STAFF_SECTIONS.flatMap((section) => [
  section,
  ...TREE[section].map(({ part }) => `${section}/${part}` as StaffPartId),
]);

/** The sections a staff member with `permissions` sees, each with only the parts they can open. */
export function sectionsFor(permissions: readonly Permission[]): StaffSection[] {
  return SECTIONS.map((section) => ({
    ...section,
    parts: section.parts.filter((part) => canOpen(permissions, part.id)),
  })).filter((section) => section.parts.length > 0);
}

/** The parts a staff member with `permissions` can open. */
export function partsFor(permissions: readonly Permission[]): StaffPartId[] {
  return STAFF_PARTS.filter((part) => canOpen(permissions, part));
}

/** The part a path is in, by its first two folders after /staff/: /staff/supporters/campaigns/letters/7 is in Campaigns. */
export function staffPartAt(path: string): StaffPart | undefined {
  return PARTS.find((part) => path === part.href || path.startsWith(`${part.href}/`));
}

/** A part's entry in the tree. */
export function partOf(id: StaffPartId): StaffPart {
  return PARTS.find((part) => part.id === id)!;
}

/** The section a part is in. */
export const sectionOf = (part: StaffPartId): StaffSectionId => part.split("/")[0] as StaffSectionId;

/** How long a part shows as new after someone first saw it. */
export const NEW_FOR_DAYS = 3;

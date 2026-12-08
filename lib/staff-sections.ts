import type { Permission } from "@/lib/accounts/permissions";

// The staff site's one tree: four sections, each with a few parts. Sections
// are the sidebar's headings and parts its links; every page's address
// starts /staff/<section>/<part>/, the part's ID, so a part holds its list
// and every page reached from it, such as a campaign's page and its letters;
// every page, download and button names its part when it checks who is
// logged in (requireStaff()); and each kind of notification belongs to a
// part (lib/email/notification-kinds.ts). The dashboard and Your account
// are outside the tree.
// tests/checks/staff-auth.test.ts checks every page names its folder's part.

/**
 * Each section's parts, in the sidebar's order. A part's `needs`, the
 * permission that opens it, if any. `added`, the day a part went live (as
 * 2026-11-13), so for its first days it's new even to an account seeing the
 * sidebar for the first time (lib/accounts/nav-seen.server.ts).
 */
const TREE = {
  supporters: [
    { part: "people", needs: "supporters" },
    { part: "campaigns", needs: "supporters" },
    { part: "broadcasts", needs: "supporters" },
    { part: "blocked-addresses", needs: "supporters" },
    { part: "import-sign-ups", needs: "supporters" },
    { part: "waiting-room", needs: "supporters", added: "2026-11-27" },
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
    { part: "sent-emails", needs: "admin" },
    { part: "audit-log", needs: "admin" },
    { part: "errors", needs: "admin" },
    { part: "accounts", needs: "admin" },
  ],
} as const satisfies Record<string, readonly { part: string; needs?: Permission; added?: string }[]>;

export type StaffSectionId = keyof typeof TREE;

/** The sections, in the sidebar's order. */
export const STAFF_SECTIONS = Object.keys(TREE) as StaffSectionId[];

/** A part, as `section/part`: its ID, and its address after /staff/. */
export type StaffPartId = {
  [Section in StaffSectionId]: `${Section}/${(typeof TREE)[Section][number]["part"]}`;
}[StaffSectionId];

/** What a page names as its place when it checks who is logged in: a part, or one of the two pages outside the tree. */
export type StaffPlace = StaffPartId | "dashboard" | "me";

export type StaffPart = { id: StaffPartId; href: string; needs?: Permission; added?: string };

export type StaffSection = { id: StaffSectionId; parts: StaffPart[] };

const SECTIONS: readonly StaffSection[] = STAFF_SECTIONS.map((id) => ({
  id,
  parts: TREE[id].map(({ part, ...rest }) => ({
    id: `${id}/${part}` as StaffPartId,
    href: `/staff/${id}/${part}`,
    ...rest,
  })),
}));

const PARTS: readonly StaffPart[] = SECTIONS.flatMap((section) => section.parts);

/** Every part, in the sidebar's order. */
export const STAFF_PARTS: readonly StaffPartId[] = PARTS.map((part) => part.id);

/** Event `id`'s staff page, which its name leads to wherever staff see it. */
export function eventHref(id: string): string {
  return `${partOf("outreach/events").href}/${encodeURIComponent(id)}`;
}

/** Whether someone with `permissions` can open `part`: it needs nothing, or a permission they hold. */
export function canOpen(permissions: readonly Permission[], part: StaffPartId): boolean {
  const { needs } = partOf(part);
  return !needs || permissions.includes(needs) || permissions.includes("admin");
}

/**
 * canOpen() in SQL: whether the permissions in the column `permissions` open
 * the part the text expression `part` names. Every query that asks who can
 * open a part asks this.
 */
export function canOpenSql(permissions: string, part: string): string {
  const needing = (needs: Permission | undefined) =>
    `ARRAY[${PARTS.filter((one) => one.needs === needs)
      .map((one) => `'${one.id}'`)
      .join(", ")}]::text[]`;
  return `(${part} = ANY(${needing(undefined)}) OR 'admin' = ANY(${permissions})
    OR (${part} = ANY(${needing("supporters")}) AND 'supporters' = ANY(${permissions})))`;
}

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

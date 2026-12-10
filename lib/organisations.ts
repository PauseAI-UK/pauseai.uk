import type { Permission, StaffPartId } from "./staff-sections";

// The organisations the site serves, each with its own public site, staff
// pages and data (plans/organisations.md). Every row in the database belongs
// to one, by its `id` (the organisations table holds the same ids), and a
// query sees only its organisation's rows (lib/server/db.server.ts).
//
// Code asks whether an organisation has a part, or reads one of its
// settings, never which organisation it is: a new one needs only its entry
// here. tests/checks/organisations.test.ts fails on code elsewhere that
// compares an organisation's id or name.

export type Organisation = {
  /** Its id in the database, which never changes, so it can be renamed. */
  id: number;
  name: string;
  /** Its primary address. */
  origin: string;
  /** Its other addresses, such as with www. */
  otherHosts: readonly string[];
  /** The sections and parts of the staff pages it has, as an admin ticks them for a person: "all", or a list. */
  parts: "all" | readonly Permission[];
  /** What a person can open here before an admin ticks anything for them, as their first login or Add staff gives them. */
  newStaff: readonly Permission[];
};

const PAUSEAI_UK: Organisation = {
  id: 1,
  name: "PauseAI UK",
  origin: "https://pauseai.uk",
  otherHosts: ["www.pauseai.uk"],
  parts: "all",
  newStaff: ["outreach/press", "politicians/asks"],
};

const AI_TREATY_NOW: Organisation = {
  id: 2,
  name: "AI Treaty Now",
  origin: "https://aitreaty.now",
  otherHosts: ["www.aitreaty.now"],
  parts: [],
  newStaff: [],
};

export const ORGANISATIONS: readonly Organisation[] = [PAUSEAI_UK, AI_TREATY_NOW];

/** PauseAI UK, whose pages the app's (site) folders hold (lib/site-hosts.ts). */
export const PAUSEAI_UK_ORGANISATION = PAUSEAI_UK;

/** AI Treaty Now, whose page is the treaty's (lib/site-hosts.ts). */
export const TREATY_ORGANISATION = AI_TREATY_NOW;

/** The organisation an address that's no organisation's own works as, such as a deploy preview's or a local server's. */
export const DEFAULT_ORGANISATION = PAUSEAI_UK;

/** An organisation's addresses: its origin's host, then its others. */
export function hostsOf(organisation: Organisation): string[] {
  return [new URL(organisation.origin).host, ...organisation.otherHosts];
}

/** The organisation whose address `host` is, or none. */
export function organisationOfHost(host: string): Organisation | undefined {
  return ORGANISATIONS.find((organisation) => hostsOf(organisation).includes(host));
}

/** The organisation with this id: one the database holds, so it throws for any other. */
export function organisationById(id: number): Organisation {
  const found = ORGANISATIONS.find((organisation) => organisation.id === id);
  if (!found) throw new Error(`No organisation has the id ${id}`);
  return found;
}

/** Whether an organisation has a part, itself or by having its section. */
export function hasPart(organisation: Organisation, part: StaffPartId): boolean {
  if (organisation.parts === "all") return true;
  return organisation.parts.some((each) => each === part || each === part.split("/")[0]);
}

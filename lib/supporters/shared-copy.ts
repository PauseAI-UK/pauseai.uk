// The words of supporters that code of every kind reads: the server's records
// of them, and pages of other features that name one. They're apart from the
// supporters list's (./copy.ts) and the staff pages', as nearly everything
// that touches a supporter imports them, so changing a word here reaches most
// of the staff pages (docs/storyboard.md, "Which flows a review runs").
import { formWords } from "./forms";
import type { SupporterSource } from "./supporters";

/** In place of a supporter's name, when they gave none. */
export const NO_NAME = "(no name)";

/** Where a supporter came from: one of our forms, by its name (./forms.ts), Luma or CiviCRM. */
export const SOURCE_NAMES = { luma: "Luma", ...formWords("name"), civicrm: "Member" } satisfies Record<
  SupporterSource,
  string
>;

/** How a registration for an event stands, in a cell of its own. */
export const registrationWords = {
  // A registration that went through, where the status says nothing more.
  registered: "Registered",
  // A registration's status, shown only when it isn't approved. Partial, as an approved one says nothing more,
  // which `registered` stands for where a cell needs words.
  statuses: {
    pending_approval: "awaiting approval",
    waitlist: "waitlisted",
    declined: "declined",
  } as Partial<Record<string, string>>,
};

/** The page of past sign-up imports, which a change's details link to as well. */
export const PAST_IMPORTS = "Past imports";

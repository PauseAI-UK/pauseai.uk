// The words of the staff pages' frame: the sidebar, with each section's and part's name.
import { count } from "@/lib/content/plural";
import type { StaffPartId, StaffSectionId } from "@/lib/staff-sections";

/** That these are an organisation's staff pages, after its name. */
const STAFF = "Staff";

export const shellCopy = {
  nav: {
    // At the left of the bar, and the way to the home page: the organisation's name, then that these are its
    // staff pages. Beside a picture of its name, `staff` alone.
    title: (name: string) => `${name} ${STAFF}`,
    staff: STAFF,
    // The round button on the sidebar's edge, by its title, that folds it to a strip, and back, for a screen reader.
    fold: "Fold the menu",
    unfold: "Unfold the menu",
    home: "Dashboard",
    // The sections and their parts, in the sidebar.
    sections: {
      supporters: "Supporters",
      politicians: "Politicians",
      outreach: "Outreach",
      admin: "Admin",
      // Over your address, which leads to your own page.
      profile: "Your account",
    } satisfies Record<StaffSectionId | "profile", string>,
    parts: {
      "supporters/people": "Supporters",
      "supporters/campaigns": "Campaigns",
      "supporters/broadcasts": "Broadcasts",
      "supporters/blocked-addresses": "Blocked addresses",
      "supporters/import-sign-ups": "Import sign-ups",
      "supporters/waiting-room": "Waiting room",
      "politicians/people": "Politicians",
      "politicians/asks": "Asks",
      "politicians/mailings": "Mailings",
      "politicians/correspondence": "Correspondence",
      "politicians/addresses-to-fix": "Addresses to fix",
      "outreach/events": "Events",
      "outreach/conferences": "Conferences",
      "outreach/press": "Press",
      "admin/scheduled-jobs": "Scheduled jobs",
      "admin/sent-emails": "Sent emails",
      "admin/audit-log": "Audit log",
      "admin/errors": "Errors",
      "admin/accounts": "Staff accounts",
    } satisfies Record<StaffPartId, string>,
    // Beside a page the staff member first saw in the last 3 days.
    newTag: "new",
    logout: "Log out",
    // Beside a page, how many notifications wait on it, for a screen reader: theirs, and everyone else's.
    waiting: {
      yours: (n: number) => `${count(n, "of yours waits", "of yours wait")}`,
      others: (n: number) => `${count(n, "of others' waits", "of others' wait")}`,
    },
  },
  // Over any page whose button called the server after a deploy that renamed, moved or removed what it calls.
  siteUpdated: {
    title: "The site has been updated",
    words: "This page can't save or send any more. Reload it and try again.",
    kept: "Don't worry, this draft's changes are kept in the browser.",
    reload: "Reload",
    close: "Close, to copy something first",
  },
  // In place of a page that threw, beside the navigation (StaffError).
  error: {
    title: "This page hit an error",
    words: "The error has been recorded. Try again, and tell an admin if it keeps happening.",
    // The button that loads the page again.
    retry: "Try again",
  },
  // In place of a page in a part of the site someone can't open, beside the navigation (StaffForbidden): its title;
  // an amber strip naming the permission it needs, the part's, with its section only where the two differ
  // ("within"); then a button for each admin who can give it, to email them, with the email's subject. The "any"
  // words are for a page whose part can't be told from its address.
  forbidden: {
    title: "You don't have permission to see this page",
    alone: (part: string) => `${part} permission`,
    within: (part: string, section: string) => `${part} permission, in ${section}`,
    words: (permission: string) => `You need the ${permission}. Ask an admin to give it to you.`,
    anyWords: "Ask an admin to give you permission.",
    email: (admin: string) => `Email ${admin}`,
    subject: (part: string) => `Access to ${part} on the staff site`,
    anySubject: "Access to a page on the staff site",
  },
  // In place of a page whose record isn't there, beside the navigation (StaffNotFound): its title, and under it why.
  notFound: {
    title: "Not found",
    words: "This record isn't here. It may have been deleted, erased or merged into another.",
  },
};

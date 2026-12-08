// The words of the staff pages' frame: the sidebar, with each section's and part's name.
import { count } from "@/lib/content/plural";
import type { StaffPartId, StaffSectionId } from "@/lib/staff-sections";

export const shellCopy = {
  nav: {
    // At the left of the bar, and the way to the home page.
    title: "PauseAI Staff",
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
  // In place of a page in a part of the site someone can't open, beside the navigation (StaffForbidden): its title,
  // under it why, naming the part and its section, then the admins who can tick it for them, each a link to email
  // them with the subject below.
  forbidden: {
    title: (part: string) => `⁂ You can't open ${part}`,
    words: (part: string, section: string) =>
      `⁂ This page is in ${part}, in ${section}, which isn't ticked for you. Any of these admins can tick it.`,
    subject: (part: string) => `⁂ Could you let me open ${part} on the staff site?`,
    // The same, for a page whose part can't be told from its address.
    anyTitle: "⁂ You can't open this page",
    anyWords: "⁂ This page isn't ticked for you. Any of these admins can tick it.",
    anySubject: "⁂ Could you let me open a page on the staff site?",
  },
  // In place of a page whose record isn't there, beside the navigation (StaffNotFound): its title, and under it why.
  notFound: {
    title: "Not found",
    words: "This record isn't here. It may have been deleted, erased or merged into another.",
  },
};

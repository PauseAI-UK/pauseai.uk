// The words of staff accounts that the server or pure code uses, or both
// it and the staff pages: the dev login, and the accounts
// page and its permissions' names.
// The staff pages' own are in app/(staff)/staff/_components/accounts/copy.ts.

import { defineProblems } from "@/lib/problems";

/**
 * The domains whose accounts can log in to an organisation's staff pages
 * (its `staffDomains`), in a sentence, each with `before` it: "pauseai.uk",
 * or "@pauseai.uk".
 */
export function staffDomainsInWords(domains: readonly string[], before = ""): string {
  const each = domains.map((domain) => `${before}${domain}`);
  return each.length === 1 ? each[0] : `⁂ ${each.join(" or ")}`;
}

/** Names in a sentence: "Press", "Press and Asks", "Press, Asks and Events". */
function listed(names: readonly string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export const accountsCopy = {
  // The dev login's box under the login card, in a fixture build only.
  devLogin: {
    // Before what a shared inbox's address is, in the dev login.
    lettersInbox: "Letters inbox",
    policyInbox: "Policy inbox",
    title: "Development only: sign in now as",
    hint: "This appears when DATA_FIXTURES=1 and never in production.",
    // Beside each address: what it can open, as the sidebar names it, or that it opens nothing.
    noPermissions: "Account with no permissions",
    noAccount: "No account yet: logging in makes one",
  },
  // The accounts page (/staff/admin/accounts), for admins: who may use the staff
  // pages, and what each may do.
  accounts: {
    title: "Staff accounts",
    // Under the title.
    intro: "Who can log in, their permissions, and what they're notified about",
    // The table's last rows, one for each of the organisation's staff domains: everyone else there, who can log in
    // and gets what a new account can open; and across the rest of the row, in grey, what that means, naming the
    // parts a new account opens (`opens`), or for an organisation whose new accounts open no part, that they don't.
    everyone: (domain: string) => `*@${domain}`,
    everyoneNote: (domain: string, opens: readonly string[]) =>
      opens.length
        ? `Anyone with a @${domain} address can log in, and can then open ${listed(opens)}.`
        : `⁂ Anyone with a @${domain} address can log in, and then sees the dashboard and their own account.`,
    columns: {
      who: "Account",
      name: "Name",
      permissions: "Permissions",
      notifiedAbout: "Notified about all",
      lastSeen: "Last seen",
    },
    // On a staff member's page, after when the account was added: who added it, or that its first login did.
    addedBy: (who: string) => `by ${who}`,
    addedByLogin: "by login",
    // For an account that has never logged in or been seen.
    never: "Never",
    // At the top right, the button that opens the field for the address of someone new (its label, read aloud) and its
    // button, which adds them as a row, with what a new account can open.
    addStaff: "Add staff",
    // The field's label, then what's in it until something is typed.
    addLabel: "Email:",
    addTitle: (domains: readonly string[]) => `${staffDomainsInWords(domains, "@")} email address`,
    add: "Add",
    save: "Save",
    // Just after an account is removed, over the table till its × closes it, what it leaves them.
    removeNote: "They will still be able to log in with basic permissions, unless their Gmail is disabled too.",
    closeRemoved: "Close",
    // Beside Add, or above the table after a Save, when the address isn't at one of the organisation's staff domains.
    notPauseai: (domains: readonly string[]) =>
      `Only addresses ${staffDomainsInWords(domains, "@")} can have an account.`,
    // Beside Add, when the address is in the table already.
    alreadyThere: "They're in the table already.",
    // When a change would leave a part of the site with nobody notified about all of it: someone's permissions, their
    // account's removal, or their Notifications.
    lastOnAll:
      "You're the last one on All for that part of the site, so can't leave it. Put someone else on All first.",
    // When a change would leave no admin.
    lastAdmin: "The last administrator can't be removed or lose permissions to administrate.",
  },
};

// What went wrong logging in (lib/problems.ts), kept as an error, on the errors page and emailed to staff.
export const accountProblems = defineProblems("accounts", {
  // Someone chose their account on Google's page, but the site couldn't learn who they were from Google, or, for a
  // deploy preview, couldn't sign the login it passes on. They're back on the login page, told to try again.
  googleLoginFailed: "Logging a staff member in with Google failed at the last step",
});

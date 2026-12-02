// The words of staff accounts that the server or pure code uses, or both
// it and the staff pages: the dev login, and the accounts
// page and its permissions' names.
// The staff pages' own are in app/(staff)/staff/_components/accounts/copy.ts.

import { defineProblems } from "@/lib/problems";

export const accountsCopy = {
  // The dev login's box under the login card, in a fixture build only.
  devLogin: {
    // Before what a shared inbox's address is, in the dev login.
    lettersInbox: "Letters inbox",
    policyInbox: "Policy inbox",
    title: "Development only: sign in now as",
    hint: "This appears when DATA_FIXTURES=1 and never in production.",
    // Beside each address: what it may do.
    permissions: (names: string) => `${names} permissions`,
    noPermissions: "Account with no permissions",
    noAccount: "No account yet: logging in makes one",
  },
  // The accounts page (/staff/accounts), for admins: who may use the staff
  // pages, and what each may do.
  accounts: {
    title: "Staff accounts",
    // Under the title.
    intro: "Who can log in, their permissions, and what they're notified about",
    // The table's last row: everyone else at pauseai.uk, who can log in with no permissions; and across the rest of
    // the row, in grey, what that means.
    everyone: "*@pauseai.uk",
    everyoneNote: "Anyone with a @pauseai.uk address can log in with no extra permissions.",
    names: {
      admin: "Admin",
      supporters: "Supporters",
    } as Record<string, string>,
    // On a staff member's page, under each permission's name: what it opens.
    opens: {
      supporters: "View information about supporters, include personal details.",
      admin: "⁂ Set permissions for staff accounts and view the audit log, with every other permission too.",
    } as Record<string, string>,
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
    // button, which adds them as a row, with no permissions.
    addStaff: "Add staff",
    // The field's label, then what's in it until something is typed.
    addLabel: "Email:",
    addTitle: "@pauseai.uk email address",
    add: "Add",
    save: "Save",
    // Just after an account is removed, over the table till its × closes it, what it leaves them.
    removeNote: "They will still be able to log in with basic permissions, unless their Gmail is disabled too.",
    closeRemoved: "Close",
    // Beside Add, or above the table after a Save, when the address isn't at pauseai.uk.
    notPauseai: "Only addresses @pauseai.uk can have an account.",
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

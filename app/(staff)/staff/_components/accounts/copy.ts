// Every word of logging in and of staff accounts that only the staff pages
// show, with those the server uses too (lib/accounts/copy.ts). The Gmail
// card on your own page has the sending layer's words (emailCopy.gmail).
import { accountsCopy as wordsTheServerUses, staffDomainsInWords } from "@/lib/accounts/copy";

export const accountsCopy = {
  ...wordsTheServerUses,
  login: {
    title: "Staff log in",
    // Each names the organisation's staff domains, whose accounts can log in (staffDomainsInWords).
    intro: (domains: readonly string[]) => `Sign in with your ${staffDomainsInWords(domains)} Google account.`,
    keep: "Keep me signed in",
    button: "Sign in with Google",
    // Back from Google, when signing in didn't work, or the account chosen wasn't at one of the staff domains.
    failed: "Signing in didn't work. Please try again.",
    other: (domains: readonly string[]) =>
      `Only ${staffDomainsInWords(domains)} accounts can sign in. Choose your ${staffDomainsInWords(domains)} account on Google's page.`,
    // On a local build without DATA_FIXTURES=1, which Google can't sign in to: the card takes an address, and prints a
    // link in the dev server's terminal. Then, the page says to look there.
    local: {
      intro: (domains: readonly string[]) =>
        `This is a local build, so Google can't sign you in here. Type your ${staffDomainsInWords(domains)} address and a link to sign in appears in the dev server's terminal.`,
      emailLabel: "Email",
      button: "Print a sign in link",
      printed: (domains: readonly string[]) =>
        `If that's a ${staffDomainsInWords(domains)} address, the link to sign in is in the dev server's terminal. Open it in this browser.`,
    },
  },
  // Your own page: your sessions and your Gmail.
  me: {
    title: "Your account",
    sessionsTitle: "Where you're logged in",
  },
  // The Notifications card, on your own page and on a staff member's (/staff/admin/accounts/<address>): a row for each
  // category of notification, saying whether they're notified about only their own or all of it, who else gets all
  // of it, and whether it's emailed to them, then Save.
  notifications: {
    title: "Notifications",
    // `colour` is what the organisation's accent is called ("orange"), which a number of theirs is in, as others' are grey.
    intro: (colour: string) =>
      `Your notifications show as ${colour} numbers in the sidebar, and are emailed to you if you choose "Email". You're always notified about things you made and watch, tick "All" to be notified about everything in that part of the site.`,
    // On a staff member's page, for the admin looking, who chooses both for them.
    introFor: (colour: string) =>
      `Their notifications show as ${colour} numbers in their sidebar, and are emailed to them if you choose "Email". They're always notified about things they made and watch, tick "All" to notify them about everything in that part of the site.`,
    // Over the ticks: All, for every notification in a part, not only about what they watch; and whether it's emailed.
    // The first, over the parts, is for a screen reader alone, as the parts' names say it to the eye.
    columns: {
      part: "Part of the site",
      all: "All",
      email: "Email",
      whoElse: "Who else gets all notifications",
    },
    // The All tick's name for a screen reader, which the column's heading says to the eye.
    label: (part: string) => `All notifications in ${part}`,
    // The All tick on a section's heading, for someone who can open the whole section, for a screen reader: every
    // part in it, a part added later too.
    sectionLabel: (section: string) => `All notifications in every part of ${section}`,
    // The "i" beside a part's name: its name for a screen reader, and the heading of the list it opens, of the kinds
    // of notification in the part.
    kindsName: (part: string) => `What's in ${part}`,
    kindsHeading: (part: string) => `Notifications in ${part}`,
    // Who else gets all of a part, when nobody but them does.
    nobodyElse: "–",
    // The tick for whether it's emailed, for a screen reader: on your own page, and on a staff member's.
    emailLabel: (part: string) => `Email me about ${part}`,
    emailLabelFor: (part: string) => `Email them about ${part}`,
  },
  // A staff member's page (/staff/admin/accounts/<address>), for admins.
  account: {
    // Under their address: their name, if they've one, and when they were last seen.
    lastSeen: "Last seen",
    // What they can open: a tick on each section's heading and on each part under it, like the sidebar, then Save.
    permissionsTitle: "Permissions",
    // Their sessions.
    sessionsTitle: "Where they're logged in",
    noSessions: "Nowhere",
    logOutEverywhere: "Log them out everywhere",
    // When and by whom the account was added, when it last logged in, its Gmail, then Remove, pressed twice.
    accountTitle: "Account",
    added: (when: string) => `Added ${when}`,
    lastLogin: "Last login",
    gmail: (when: string) => `Gmail connected since ${when}`,
    remove: "Remove the account",
    // After Remove the account's first press, asking for a second.
    removeAgain: "Press again to remove it",
    // At the top of the page, when the account was removed since the page loaded.
    gone: "This account has been removed since the page loaded.",
  },
  // Your sessions, on your own page (/staff/me): one row each, and a way to end them all.
  sessions: {
    // With the organisation's name as its staff pages say it (staffNameOf()).
    intro: (name: string) => `You're logged into the ${name} Staff pages on these devices.`,
    // Under a session's browser and system: each before its time, then, for one that is, that it's kept.
    started: "Logged in",
    ends: "Ends",
    kept: "Kept signed in",
    // Beside the session of the browser looking.
    thisBrowser: "This browser",
    // In place of the browser and system, when what the browser sent names neither.
    unknown: "Unknown browser",
    logOutEverywhere: "Log out everywhere",
  },
};

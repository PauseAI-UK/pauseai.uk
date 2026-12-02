// Every word of logging in and of staff accounts that only the staff pages
// show, with those the server uses too (lib/accounts/copy.ts). The Gmail
// card on your own page has the sending layer's words (emailCopy.gmail).
import { accountsCopy as wordsTheServerUses } from "@/lib/accounts/copy";

export const accountsCopy = {
  ...wordsTheServerUses,
  login: {
    title: "Staff log in",
    intro: "Sign in with your pauseai.uk Google account.",
    keep: "Keep me signed in",
    button: "Sign in with Google",
    // Back from Google, when signing in didn't work, or the account chosen wasn't a pauseai.uk one.
    failed: "Signing in didn't work. Please try again.",
    other: "Only pauseai.uk accounts can sign in. Choose your pauseai.uk account on Google's page.",
    // On a local build without DATA_FIXTURES=1, which Google can't sign in to: the card takes an address, and prints a
    // link in the dev server's terminal. Then, the page says to look there.
    local: {
      intro:
        "This is a local build, so Google can't sign you in here. Type your pauseai.uk address and a link to sign in appears in the dev server's terminal.",
      emailLabel: "Email",
      button: "Print a sign in link",
      printed:
        "If that's a pauseai.uk address, the link to sign in is in the dev server's terminal. Open it in this browser.",
    },
  },
  // Your own page: your sessions and your Gmail.
  me: {
    title: "Your account",
    sessionsTitle: "Where you're logged in",
  },
  // The Notifications card, on your own page and on a staff member's (/staff/accounts/<address>): a row for each
  // category of notification, saying whether they're notified about only their own or all of it, who else gets all
  // of it, and whether it's emailed to them, then Save.
  notifications: {
    title: "Notifications",
    intro: "You're notified by the orange numbers in the sidebar, and by email if you choose.",
    // On a staff member's page, for the admin looking, who chooses both for them.
    introFor: "They're notified by the orange numbers in their sidebar, and by email if that's ticked.",
    columns: {
      category: "Part of the site",
      notified: "Notified about",
      whoElse: "Who else gets all notifications",
      email: "Email",
    },
    // The choices: only their own (about mailings, campaigns and broadcasts they watch, or their own Gmail), or all of it. Where
    // nothing in a category can be someone's own, the first says none.
    choices: { own: "Only mine", none: "None", all: "All" },
    // Its name for a screen reader, which the choices alone wouldn't say.
    label: (category: string) => `What you're notified about in ${category}`,
    // The "i" beside a part's name: its name for a screen reader, and the heading of the list it opens, of the kinds
    // of notification in the part.
    kindsName: (category: string) => `What's in ${category}`,
    kindsHeading: (category: string) => `Notifications in ${category}`,
    // Who else gets all of a category, when nobody but them does.
    nobodyElse: "–",
    // The tick for whether it's emailed, for a screen reader: on your own page, and on a staff member's.
    emailLabel: (category: string) => `Email me about ${category}`,
    emailLabelFor: (category: string) => `Email them about ${category}`,
  },
  // A staff member's page (/staff/accounts/<address>), for admins.
  account: {
    // Under their address: their name, if they've one, and when they were last seen.
    lastSeen: "Last seen",
    // Their permissions, a tick each with what it opens under it, then Save.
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
    removeAgain: "⁂ Press again to remove it",
    // At the top of the page, when the account was removed since the page loaded.
    gone: "This account has been removed since the page loaded.",
  },
  // Your sessions, on your own page (/staff/me): one row each, and a way to end them all.
  sessions: {
    intro: "You're logged into the PauseAI Staff pages on these devices.",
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

// The staff interface's shared words. The kit's (ui/): the page title, the
// trail above a page, deleting, and a list's search, filters, paging and
// downloads. And the domain's words several features read: the houses,
// answers' statuses, countries, fields, the politicians' markers, a logged
// entry's fields, a link to a letter's page, and how many politicians. Each
// feature's own words are in its copy object.

import { count, plural } from "@/lib/content/plural";

const META_TITLE = "PauseAI Staff";
const INVITED_WORDS = { letter: "Asked", event: "Invited" };
const NO_REPLY = "(no reply)";

export const staffVocabulary = {
  metaTitle: META_TITLE,
  // A choice of an MP in a filter, the supporters' and the correspondence's: the MP and their constituency.
  mpChoice: (name: string, constituency: string) => `${name}, ${constituency}`,
  // A staff page's title in the window's tab: its own, then the interface's.
  tabTitle: (title: string) => `${title} - ${META_TITLE}`,
  // How long from now till something, as dueIn() reckons it: within the hour in minutes, within two days in hours,
  // then in days; or that it's due, its time come.
  dueIn: {
    minutes: (n: number) => plural(n, "in 1 minute", `in ${n} minutes`),
    hours: (n: number) => plural(n, "in 1 hour", `in ${n} hours`),
    days: (n: number) => `in ${n} days`,
    now: "due now",
  },
  // The tooltip on a link out of the site, beside its arrow, which a screen reader reads as its description.
  opensInNewTab: "(opens in a new tab)",
  // The trail above a page's head, as a screen reader names it.
  breadcrumb: "Where this page is",
  // Under a form's title: the identifier it gives the thing, in its address, then the identifier (Identified).
  identifier: "Identifier: ",
  // Any Delete pressed twice (DeleteTwice), after its first press, asking for a second.
  deleteIt: "Press again to delete it",
  // The same, short, where there's little room (a note's buttons).
  deleteItShort: "Confirm?",
  // Any form (ResultForm), when what it sent never arrived, or the server threw.
  notDone: "That didn’t work. Try again.",
  houses: {
    commons: "House of Commons",
    lords: "House of Lords",
    "scottish-parliament": "Scottish Parliament",
    senedd: "Welsh Parliament",
    "ni-assembly": "Northern Ireland Assembly",
    other: "Other",
  } as Record<string, string>,
  // A person's answer to an ask (lib/asks/asks.ts): a letter's yes, an event's yes, then either's other answer
  // (what it was is in its note) and no.
  statuses: {
    signed: "Signed",
    going: "Going",
    other: "Other reply",
    declined: "Declined",
  } as Record<string, string>,
  // Someone asked who hasn't answered, by the ask's kind (standingWord).
  invited: INVITED_WORDS as Record<string, string>,
  // The same, as a choice beside the answers, which has room to say they haven't answered: the politicians list's
  // filter, a politician's form and its asks card, and the columns of an ask's page. The card breaks the line before
  // the words after it.
  noReplyYet: {
    letter: `${INVITED_WORDS.letter} ${NO_REPLY}`,
    event: `${INVITED_WORDS.event} ${NO_REPLY}`,
  } as Record<string, string>,
  noReplyYetAfter: NO_REPLY,
  // Someone never asked: no letter put the ask to them, and nothing's recorded. By the ask's kind, as above.
  neverAsked: { letter: "Never asked", event: "Never invited" } as Record<string, string>,
  // Everyone asked, answered or not: the politicians list's ask filter before one way is chosen.
  everyoneAsked: { letter: "Everyone asked", event: "Everyone invited" } as Record<string, string>,
  // Whether a notable person is in office, on a politician's page and the list, and beside an ask's answers.
  personStatuses: {
    in_office: "In office",
    died: "Died",
    retired: "Retired",
    left_office: "No longer in office",
  } as Record<string, string>,
  // The politicians' markers (lib/politician-flags.ts), which the politicians', letters' and every email's lists
  // filter by, and a test politician's tag beside their name.
  politicianFlags: {
    important: "Important target",
    connection: "Personal connection",
    test: "Test politician",
  } as Record<string, string>,
  countries: {
    england: "England",
    scotland: "Scotland",
    wales: "Wales",
    "northern-ireland": "Northern Ireland",
  } as Record<string, string>,
  fields: {
    name: "Name",
    salutation: "Salutation",
    constituency: "Constituency",
    party: "Party",
    email: "Email",
    house: "House",
  },
  // The button beside a list's search box; its other filters apply as soon as they're chosen.
  search: "Search",
  // After a list's filters: the list with none.
  resetFilters: "Clear filters",
  // A list's filters: the × in the search box, + Filter, which offers the filters not on, and on a filter's
  // chip, the way to take it off.
  filters: {
    // A date filter's choices: those of the last so many days.
    lastDays: (days: number) => `Last ${days} days`,
    clearSearch: "Clear the search",
    add: "+ Filter",
    // The other half of + Filter: adds a choice the list leaves out. Its menu's heading, and a left-out choice's chip.
    except: "Except",
    exceptHeading: "Leave out those with",
    not: "not",
    notChip: (label: string, value: string) => `${label}: not ${value}`,
    // The choices of a filter on one chip, in its words, which finds any of them, or leaves them all out.
    anyOf: (values: string[]) => values.join(" or "),
    // In a chip's menu: the same choices, left out rather than found, or found rather than left out, one or several.
    exceptThis: "Except this",
    exceptThese: "Except these",
    onlyThis: "Only this",
    onlyThese: "Only these",
    // In a chip's menu: turns its rows to boxes, to choose several; then, in its place, back to one.
    addChoice: "+ Add",
    justOne: "Just one",
    remove: "Remove",
    // Over a long list of a filter's choices: narrows them as it's typed in.
    narrow: "Search these",
    // A place filter's distance, for a screen reader.
    within: "Within",
    // A list's page title, in the browser's tab, with its search and filters that are on, shortened.
    pageTitle: (title: string, filters: string) => `${title}: ${filters}`,
    // The chip at the right of a list's filters: its saved filters, and saving what's on.
    saved: {
      chip: "Saved",
      save: "Save",
      edited: "edited",
      saveTitle: "Save this filter",
      name: "Name",
      shared: "All staff see the same saved filters.",
      cancel: "Cancel",
      find: "Find a saved filter",
      count: (n: number) => `${n} saved ${plural(n, "filter", "filters")}, shared by all staff`,
      none: "No saved filters yet. Set some filters and press Save.",
      update: "Update for all",
      saveAsNew: "Save as new",
      undo: "Undo my changes",
      // A row's menu, its button named after the row.
      rowMenu: (name: string) => `More for ${name}`,
      rename: "Rename",
      deleteForEveryone: "Delete for all",
      // Over the list, when a saved filter names something that has gone.
      gone: (what: string) => `Part of this saved filter no longer exists: “${what}”. It has been left out.`,
      // Why a saved filter's form was refused.
      refused: {
        // Naming one, with a name of only spaces.
        blank: "Give the filter a name.",
        // Renaming or updating one that someone deleted since the page loaded.
        gone: "Someone has deleted this filter.",
      },
      // A saved filter's name when erasing a supporter's details leaves none of it.
      erasedName: "Saved filter",
    },
  },
  // Under a list of more than one page.
  paging: {
    previous: "Previous",
    next: "Next",
    // The paging's name, for a screen reader.
    label: "Pages",
    // A page's number, for a screen reader.
    page: (n: number) => `Page ${n}`,
    // On a phone, between Previous and Next.
    of: (page: number, pages: number) => `Page ${page} of ${pages}`,
    // Under the list: the rows on this page, of how many.
    range: (from: number, to: number, total: number) => `${from}–${to} of ${total}`,
  },
  // Over a list, after its count: the rows on this page, when there's more than one; then its downloads, of every page.
  lists: {
    showing: (from: number, to: number) => `showing ${from}–${to}`,
    // The button that opens the downloads, of every page, and each format in its menu.
    download: "Download",
    formats: { csv: "CSV, for a spreadsheet", json: "JSON, for an agent", vcf: "vCard, for WhatsApp" },
  },
  // A link to a letter's page, in a list of letters or of a mailing's recipients, with its replies when there are some.
  letterAndReplies: (n: number) => plural(n, "Letter and reply →", "Letter and replies →"),
  theLetter: "Letter →",
  // How many politicians: those an ask or a mailing was put to.
  politicians: (n: number) => count(n, "politician", "politicians"),
  // A logged entry's fields, in the audit log and a politician's history.
  logged: {
    // The details as they were logged.
    json: "JSON",
    // A field with nothing in it, before or after an edit.
    empty: "(none)",
    // A mark, on or off, before or after an edit.
    on: "on",
    off: "off",
    // Each logged field's name, before its value, where the politician fields' names don't cover it.
    labels: {
      airtableId: "Airtable",
      importantTarget: "Important target",
      personalConnection: "Personal connection",
      address: "Address",
      note: "Note",
      reference: "Request",
      reason: "Reason",
      kind: "Kind",
      status: "Status",
      campaign: "Campaign",
      date: "Date",
      from: "Before",
      to: "Permissions",
      permissions: "Permissions",
      pdfUrl: "PDF",
      error: "Error",
      eventId: "Event",
      owner: "Owner",
      previous: "Before",
      url: "Google Doc",
      // The press survey's finds and the pieces on /press.
      article: "Article",
      findId: "Find",
      coverageId: "Piece",
    } as Record<string, string>,
  },
};

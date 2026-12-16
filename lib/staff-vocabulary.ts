// The staff interface's shared words. The kit's (ui/): the page title, the
// trail above a page, deleting, and a list's search, filters, paging and
// downloads. And the few of the domain's that features which can't use one
// another both read: whether a person is in office, the politicians'
// markers, a logged entry's fields, a link to a letter's page, and how many
// politicians. Each feature's own words are in its copy object.

import { count, plural } from "@/lib/content/plural";
import { staffNameOf } from "./organisation-names";
import type { Organisation } from "./organisations";
import type { PoliticianFlag } from "./politician-flags";
import type { PersonStatus } from "./politicians/filters";

/**
 * The language the staff pages' words are written in, British English,
 * whichever organisation's they are: for a number, a list or an order of
 * words in one of their sentences. A date or a time is written the
 * organisation's country's way instead (lib/staff-time.ts).
 */
export const STAFF_WORDS_LOCALE = "en-GB";

/** That these are an organisation's staff pages, after its name. */
const STAFF = "Staff";

/** The staff pages' own title, after the organisation's name as they say it (staffNameOf()): "PauseAI Staff". */
const siteTitle = (name: string) => `${name} ${STAFF}`;

export const staffVocabulary = {
  siteTitle,
  // The same beside a picture of the organisation's name, which says the name (StaffNav).
  staff: STAFF,
  // A choice of an MP in a filter, the supporters' and the correspondence's: the MP and their constituency.
  mpChoice: (name: string, constituency: string) => `${name}, ${constituency}`,
  // A staff page's title in the window's tab: its own, then the interface's, with the organisation's name as its
  // staff pages say it.
  tabTitle: (title: string, name: string) => `${title} - ${siteTitle(name)}`,
  // How long from now till something, as dueIn() reckons it: within the hour in minutes, within two days in hours,
  // then in days; or that it's due, its time come.
  dueIn: {
    minutes: (n: number) => plural(n, "in 1 minute", `in ${n} minutes`),
    hours: (n: number) => plural(n, "in 1 hour", `in ${n} hours`),
    days: (n: number) => `in ${n} days`,
    now: "due now",
  },
  // A link out of the site's description, which a screen reader reads, as the arrow after it says so to the eye.
  opensInNewTab: "(opens in a new tab)",
  // The trail above a page's head, as a screen reader names it.
  breadcrumb: "Where this page is",
  // Under a form's title: the identifier it gives the thing, in its address, then the identifier (Identified).
  identifier: "Identifier: ",
  // A new campaign's or conference's slug, as the end of its public web address (PublicUrlField).
  publicUrl: "Public URL",
  // A Delete pressed twice (DeleteTwice), after its first press, asking for a second, as most say it.
  deleteIt: "Press again to delete it",
  // The same, short, where there's little room: a note's buttons, a template's, and Discard (PressTwice).
  deleteItShort: "Confirm?",
  // Any form (ResultForm), when what it sent never arrived, or the server threw.
  notDone: "That didn’t work. Try again.",
  // Whether a notable person is in office, on a politician's page and the list, and beside an ask's answers.
  personStatuses: {
    in_office: "In office",
    died: "Died",
    retired: "Retired",
    left_office: "No longer in office",
  } satisfies Record<PersonStatus, string>,
  // The politicians' markers (lib/politician-flags.ts), which the politicians', letters' and every email's lists
  // filter by, and a test politician's tag beside their name.
  politicianFlags: {
    important: "Important target",
    connection: "Personal connection",
    test: "Test politician",
  } satisfies Record<PoliticianFlag, string>,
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
    // Each logged field's name, before its value, where the politician fields' names don't cover it. Partial, as
    // the fields are whatever an entry logged, and one not here is said by its own name (fieldLabel()).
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
    } as Partial<Record<string, string>>,
  },
};

/**
 * What the window's tab says on an organisation's staff pages, for their
 * layout's metadata: the interface's title alone, and around a page's own.
 */
export function staffTabTitles(organisation: Organisation): { default: string; template: string } {
  const name = staffNameOf(organisation);
  return { default: siteTitle(name), template: staffVocabulary.tabTitle("%s", name) };
}

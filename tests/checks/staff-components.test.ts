import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Each staff feature's code is in its own folders: its components in
// app/(staff)/staff/_components/<feature>/, its logic in lib/<feature>/
// (docs/code-structure.md, "Feature folders"). At the top of those folders,
// and of lib/server/, are only what every feature stands on, and the public
// site's own helpers (STAYS): a new file goes in its feature's folder, or
// here with why. A file is named by its name up to the first dot, so a component's
// stylesheet, tests and examples go with it.
const ROOT = join(__dirname, "..", "..");
const STAFF_COMPONENTS = "app/(staff)/staff/_components";

const STAYS: Record<string, string[]> = {
  [STAFF_COMPONENTS]: [
    // A link to one of the public site's campaigns (lib/content/pauseai-uk/campaigns.ts), which supporters', politicians', letters'
    // and the audit log's pages show: in campaigns', it would make politicians use campaigns, which use politicians.
    "CampaignName",
  ],
  lib: [
    // What every feature's lists and forms are made with: how a list, its filter bar, and a filter that's saved
    // or kept by a mailing are defined and read. Each list's own definition is its feature's
    // (lib/<feature>/list-search.ts). And the politicians' markers, which the politicians', letters' and every
    // email's lists filter by.
    "filter-choices",
    "list-params",
    "politician-flags",
    "saved-filters",
    "staff-forms",
    "staff-links",
    "staff-list",
    "staff-list-filters",
    "staff-lists",
    "staff-sort",
    "staff-vocabulary",
    "stored-filters",
    "time-windows",
    // What each parliament's house is, and the words written around a politician's name: letters reads a house's
    // addresses and a name's titles, and may not use politicians, whose they'd otherwise be.
    "politician-houses",
    "politician-names",
    // Where a message is in Gmail, which a notification's strip links to, and may not use email.
    "gmail-links",
    // The marks a sentence is kept whole with, round its links and bold words, which every feature's copy may have.
    "marked",
    // What each kind of campaign is, which supporters' and the dashboard's queries ask, and may not use campaigns.
    "campaign-kinds",
    // Who sends a mailing or a broadcast, and what each provider is, with their words: broadcasts', mailings' and
    // the blocked addresses' code reads it, and mailings and email may not use broadcasts.
    "providers",
    "providers-copy",
    // A staff member's name in words, which every feature that shows who did something uses.
    "staff-member",
    // The staff page to go back to after a form, which the asks', mailings', saved filters' and Gmail's forms take.
    "staff-back",
    // The audit log, which every feature writes to: what each entry holds, and a field's change.
    "audit-events",
    "field-changes",
    // A list's download as contact cards, which the supporters' and politicians' lists and the downloads make.
    "vcard",
    // The staff pages' frame, which the kit and the sidebar draw: the pages in their sections, their kinds, the sidebar's folding.
    "staff-nav",
    "staff-page-kinds",
    "staff-sections",
    // What a form's server code answers, and how the browser asks the site's own routes, for every form on the
    // site, the public ones and staff's.
    "ask-server",
    "form-fields",
    "form-result",
    // Small helpers any page may use.
    "browser-errors",
    "dated-groups",
    "email-address",
    "found",
    "leave-page",
    "metadata",
    "moved-nodes",
    "now",
    "phone",
    "postal-codes",
    "postcodes",
    "site-url",
    // Which organisation's site a request is for, by its host, and where its pages are in the app: the proxy,
    // next.config.ts and the sites' pages read it.
    "site-hosts",
    // Each organisation's redirects, which the proxy answers.
    "redirects",
    // The organisations the site serves, which every query is limited to one of.
    "organisations",
    // What an organisation is called in the staff pages' words: its address, and its name as they say it.
    "organisation-names",
    // An organisation's icons, which its staff pages' layout names, and a public site's whose pages aren't under the root layout.
    "organisation-icons",
    "slugs",
    "staff-time",
    "time-range",
    "user-agent",
    "uuid",
    // The public site's own.
    "analytics",
    "calendar-days",
    "event-image-hosts",
    "going",
    "map-connector",
    "march-registration",
    "marches",
    "navigate",
    "popover-placement",
    "sentiment-map",
    "shuffle",
    "site-events",
    "site-events-url",
    "storyRender",
    "trackers",
    // The import log, which every job keeps its runs in, whichever feature's it is: each job's name, page and
    // schedule, when its cron next runs, and what its runs found (types alone, so adding to one reaches no flow), and its words.
    "cron",
    "import-runs",
    "import-run-types",
    "import-runs-copy",
    // How a feature declares the problems it reports, which every feature's copy file does, and the browser reads
    // to show a run's.
    "problems",
  ],
  "lib/server": [
    // The database and the text of its values, settings, problems and runs, the import log they're kept in and what
    // reads it, what a fixture build adds, and the words of the problems this folder's own code reports.
    "config",
    "copy",
    "db",
    "db-text",
    "fixtures-only",
    "flow-database",
    "json",
    "import-runs",
    "import-run-lists",
    "migrations-check",
    // Which organisation the work in hand is for, which db.server.ts limits each query to, and its keys to
    // outside services, which their bindings (outside-services/) read as they read config's.
    "organisation",
    "organisation-keys",
    "page-loaders",
    "problems",
    "random-id",
    // Each staff request's time and its queries', which db.server.ts counts.
    "request-timing",
    "run-store",
    // Whether a job's run in hand is tried again, which the import log decides and the job's route tells.
    "another-try",
    "sql",
    // The audit log, which every feature writes to, the sending layer and accounts included; its page reads it
    // in lib/oversight/.
    "audit",
    // Building a MIME message, which the Gmail binding (outside-services/) sends and the sending layer builds.
    "mime",
    // A secret kept encrypted in the database: a Gmail token (lib/email/) and an organisation's key (lib/keys/).
    "sealed",
    // The staff lists' search, downloads and saved filters, and opening a list with them, which each feature's
    // list hands its own definition.
    "saved-filters",
    "saved-lists",
    "search",
    "staff-download",
    "stored-filters",
    // A webhook's route, whichever service calls and whichever feature handles what it says: its route hands in
    // both.
    "webhook-route",
  ],
};

/** A file's name up to its first dot: "Notes" for Notes.tsx, Notes.module.css and Notes.browser.test.tsx. */
function baseName(file: string): string {
  return file.split(".")[0];
}

/** The names of the files at the top of `folder`, its folders left out. */
function topFiles(folder: string): string[] {
  const names = readdirSync(join(ROOT, folder), { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => baseName(entry.name));
  return [...new Set(names)];
}

describe("staff feature folders", () => {
  for (const folder of Object.keys(STAYS)) {
    it(`has at the top of ${folder} only what stays there`, () => {
      const known = new Set(STAYS[folder]);
      expect(topFiles(folder).filter((name) => !known.has(name))).toEqual([]);
    });

    it(`lists only files at the top of ${folder}, each once`, () => {
      const there = new Set(topFiles(folder));
      const listed = STAYS[folder];
      expect(listed.filter((name) => !there.has(name))).toEqual([]);
      expect(listed.filter((name, at) => listed.indexOf(name) !== at)).toEqual([]);
    });
  }

  it("names a file by its name up to the first dot", () => {
    expect(["Notes.tsx", "Notes.module.css", "Notes.browser.test.tsx", "token.d.mts", "README"].map(baseName)).toEqual([
      "Notes",
      "Notes",
      "Notes",
      "token",
      "README",
    ]);
  });
});

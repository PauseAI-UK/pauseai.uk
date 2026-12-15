# Code structure

How the code is laid out, where new code goes, and the rules that keep it
that way. Testing is in `docs/testing.md`, the look in
`docs/style-guide.md`, and what the features do in
`docs/domain-concepts.md`.

## The parts

The repo is one Next.js app with two faces, each a route group in `app/`:

- **The public sites**, `app/(sites)/`, one folder for each organisation,
  named by its slug (`lib/organisations.ts`; "Organisations", below). The
  proxy answers a request to an organisation's address from its folder,
  so `pauseai.uk/donate` is `app/(sites)/pauseai-uk/(site)/donate/`:
  - **PauseAI UK's**, `app/(sites)/pauseai-uk/`, in three groups, each
    with a layout of its own. `(site)/` is the public site: who we are, the
    blog, events, the campaigns and Email your MP. `(march)/` is the
    marches' pages and PauseCon's, a sub-site of it with a stylesheet of
    its own ("The march sign-up", below). `(tools)/` is the volunteer tools
    and trackers, and the component gallery (`/gallery`, fixture builds
    only; `docs/testing.md`, "The component gallery").
  - **AI Treaty Now's**, `app/(sites)/ai-treaty-now/`: the March for an
    AI Treaty's page, and its `/register`.
  - Each has its own `robots.txt` and `sitemap` in its folder.
  - What two sites' pages share, the marches' sections, is in
    `app/(sites)/_components/`.
- **The staff interface**, `app/(staff)/staff/`, behind Google login: the
  supporters, politicians, letters and the rest, made of features
  ("Feature folders", below). Every organisation that has staff pages
  shares it.

Route handlers are in `app/api/`, only for what needs a URL (webhooks, the
scheduled jobs' calls, the public forms' posts). The staff login's and the
Gmail connection's are in `app/(staff)/staff/api/`, and a feed or a link
that has a page's kind of address is beside the pages
(`app/(sites)/pauseai-uk/(site)/blog/feed.xml/`). Under the routes:

```
app/                      routes; each route's own components in its _components/
components/               components two or more routes use
  ui/                     the site's kit: buttons, fields, tables, tags, cards
  layout/                 the header, footer, cookie consent and banners
  <area>/                 the pieces of one area: briefings/, events/, posts/, ...
lib/                      logic, data and words; no React state
  <feature>/              a staff feature's logic (Feature folders, below)
  server/                 infrastructure: the database, settings, problems,
                          the import and audit logs' keeping
    outside-services/     one binding per outside service, the only code that calls one,
                          and what ControlAI's pages say
    fixtures/             what a fixture build answers instead of the outside services
  content/                the words shared components use, and each organisation's content
    <organisation>/       a site's content as typed data: people, posts, briefings, ...
  email-parsing/          reading email: addresses, MIME, subjects, quoted mail
  collateral/             the collateral tool's drawing engine
  *.ts                    small helpers, how a staff list and form are made, the public site's helpers
styles/                   the two global stylesheets (Styling, below)
public/                   files served as they are
  <organisation>/         a site's files: images/, and pdfs/, videos/ and data/ where it has any
  shared/images/          the pictures every organisation's staff pages show
  fonts/                  the fonts every page uses
data/                     the survey figures and signatories lib/content/ imports
netlify/                  database migrations and the scheduled functions
backup/                   the nightly database backup, a package of its own (backup/README.md)
proxy.ts                  answers each organisation's address from its folder, with its redirects, and turns away /staff without a session cookie
instrumentation.ts        keeps each error the server throws (docs/domain-concepts.md, "Errors")
instrumentation-client.ts runs in the browser before the site: lets React carry on past nodes an extension or Google Translate moved
tests/                    the storyboard, the checks of the whole repo, test helpers
  storyboard/             the Playwright suite (docs/testing.md, "The storyboard")
  checks/                 tests that read the whole repo (Rules, below)
scripts/                  the gate, and database, storyboard and worktree scripts (scripts/README.md)
plans/                    plans for work in progress, deleted when done (plans/README.md)
investments/              what would make working here faster or safer (investments/README.md)
```

Next doesn't prescribe a layout
(https://nextjs.org/docs/app/getting-started/project-structure). This is
its "split" strategy: shared code at the root, code one route uses beside
that route. Route groups such as `(sites)` don't appear in URLs, and a
folder starting with `_` is private: Next never makes it a route.

## Feature folders

The staff interface is made of features. Each has two folders of the same
name: its components in `app/(staff)/staff/_components/<feature>/` and its
logic in `lib/<feature>/`. So everything about one thing is found
together, and which feature depends on which can be seen and held.

| Feature       | What it is                                                                                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `email`       | The sending layer: sending, the connected Gmail accounts, blocked addresses, Postmark's bounce and delivery webhooks, the notifications to staff, kept messages                   |
| `accounts`    | Staff accounts: login, sessions, permissions, your own page                                                                                                                       |
| `asks`        | What we ask politicians: the asks, their kinds and the answers each allows                                                                                                        |
| `notes`       | The notes on a supporter's or a politician's page                                                                                                                                 |
| `letters`     | Letters to politicians and their lifecycle: sending, the letters inbox, replies, relays, threads, the one-off emails, and how a copy of something sent to many went               |
| `politicians` | Politicians: their records, staff's edits, addresses and aliases, correspondence, the imports of each body's members, finding an MP by postcode                                   |
| `supporters`  | Supporters and the records linked into them: places, sources, contact permissions, opt-outs, form entries, sign-up uploads                                                        |
| `mailings`    | Mailings to politicians: drafts, the letter and its merge fields, who they're for, schedule, sending                                                                              |
| `campaigns`   | The Email your MP campaigns on the staff site: their list and pages, each campaign's letter and its versions, and the campaigns staff make                                        |
| `events`      | Our events: the list, tags, owners, the Luma import and webhooks, the march's and PauseFest's events                                                                              |
| `conferences` | Conferences: named groups of our events that people sign up for together, their list, pages and form, and the sign-ups each conference's public form keeps                        |
| `erasure`     | Erasing a supporter from every table that holds them                                                                                                                              |
| `dashboard`   | The staff home: the tiles, each loading its own numbers                                                                                                                           |
| `broadcasts`  | Broadcasts to supporters, by email and WhatsApp: the writer, who they're for, sending, replies and our answers                                                                    |
| `oversight`   | What staff check the site by: the audit log's page, the emails sent, the errors seen, what each feature's emails do about a bounce, and the health checks an outside monitor asks |
| `jobs`        | The scheduled jobs: what runs each, the schedule's calls, reading Gmail, sending, the CiviCRM and ControlAI imports, tidying the logs                                             |
| `press`       | Press coverage: what `/press` shows, the nightly press survey that finds new coverage in Google News and asks an LLM about it, and the staff Press page's finds and pieces        |

Beside the features, `_components/` has `ui/`, the staff kit (the page
frame, tables, filters, menus), and `shell/`, the frame every staff page
sits in (the sidebar, and every page's name in it). `_components/email/`
has the blocked addresses' parts that need no other feature, and the
connected Gmail's.

### Which feature uses which

`FEATURES` in `oxlint.config.mts` lists each feature with the features it
may use. Every feature but `email` uses `accounts` (for `requireStaff()`
and `Permission`), and most use `email`. Leaving those two out, each row
uses only rows below it:

```
jobs          every feature whose work a job does
oversight     asks, supporters, politicians, letters, broadcasts
broadcasts    asks, supporters, politicians, letters, mailings, campaigns
conferences   events, supporters, mailings
events        supporters
erasure       supporters, letters
dashboard     asks, supporters, letters
supporters    politicians, letters
campaigns     asks, politicians, letters, mailings
mailings      asks, politicians, letters
politicians   asks, notes, letters
letters       asks
asks, notes   no others
press         no others
accounts      email
email         nothing
```

So a feature is a layer, and a change low down (`letters`) can reach
everything above it, while one high up (`broadcasts`) reaches little. A
review runs only the storyboard flows a change can reach
(`docs/testing.md`, "Which flows a review runs"), so keeping each feature
low and its imports narrow keeps reviews short. `npm run reach` lists the
files that reach the most flows.

### Why things sit where they do

Each of these follows from the order above: a feature can't use one above
it.

- **The sending layer is at the bottom.** Every feature that writes to
  anyone sends through `email`, so `email` can use none of them. What a bounce
  of a feature's email does (mark a letter, opt a supporter out) is handed
  in: each feature gives its hooks (`DeliveryHooks`), and
  `lib/oversight/delivery-problems.server.ts`, above them all, puts them
  together for the webhook and the Gmail reader.
- **The connected Gmail accounts are the sending layer's.** `send()`
  (`lib/email/sending.server.ts`) is `sendWith()` with their access, so
  they're beside it, though each is kept on a staff account's row: they
  read and write that table, and use nothing of accounts'. The Gmail card
  on your own page (`MyGmail`) is the sending layer's too, and the page,
  which is accounts', hands it the action that disconnects it.
- **The audit log and the import log are below every feature.** Every
  feature writes to the audit log (`lib/server/audit.server.ts`,
  `lib/audit-events.ts`, `lib/field-changes.ts`), and events' and
  politicians' imports keep their runs in the import log
  (`lib/import-runs.ts`, `lib/server/import-runs.server.ts`). If they
  were in `oversight` or `jobs`, every feature that logs would have to use
  those two, which are at the top. Reading the logs back for their pages
  is oversight's and jobs'. The logs use no feature's code. The import log
  is handed what emails staff about a failed run (`RunAlert`, which each
  caller of `asRun()` gives it, the sending layer's `alertStaffOfRun`),
  and the audit log's entries name features' types, which cost nothing at
  run time.
- **Asks stand alone.** An ask needs nothing of politicians, while a
  politician's record, list and page all show answers to asks. So
  politicians, mailings and letters use asks.
- **The code's campaigns are content.** Their list, words and attachments
  (`lib/content/pauseai-uk/email-your-mp.ts`), and finding one by its slug or its ask,
  sit below every feature, as letters send a campaign's attachments and
  the dashboard counts answers by campaign; the rest of the Email your MP
  form's logic is campaigns'.
- **Campaigns are above mailings.** A campaign's letter is a mailing's
  letter, written in the mailings' editor and shown as a mailing's is, so
  campaigns use mailings, never the other way. Broadcasts use campaigns
  for their links to write to an MP in one. The site's campaign pages and
  the letters route use campaigns' logic as the public site uses any
  feature's.
- **Letters is below politicians and mailings.** Both send letters and show
  them, and politicians' address book matches one-off emails, which are
  letters'. Where a letter's page shows something of a higher feature, the
  page hands it in: `LetterThread` takes `showLetter` (a mailing's letter,
  `MailingLetter`), and `LetterView` takes `answer` (politicians' `AskRow`).
- **Erasure is its own feature.** It erases from every table, so it uses
  supporters and letters. If it were in supporters, supporters and letters
  would use each other.
- **Notes are their own feature.** Supporters' and politicians' pages both
  show them, and they need only accounts.
- **The dashboard's tiles load their own numbers** (`lib/dashboard/`), and
  the page puts them together, so each group of tiles reaches only what it
  counts.
- **`lib/server/` is infrastructure only**: what any code stands on,
  whatever the feature, such as the database, settings, problems and the
  outside services' bindings. A feature's server code is in its own
  folder. A binding fetches, and gives back what its service answered; the
  feature that asked knows the service's paths and reads the answer, as
  politicians' does each body's list of members
  (`lib/politicians/official-lists.server.ts`). ControlAI's two pages are
  the exception, read beside their binding
  (`outside-services/controlai-letter.ts`, `controlai-statement.ts`), as
  the jobs, politicians' profiles, the import log and the public campaign
  pages all read them, and they need nothing of a feature.
- **`CampaignName` is at the top of `_components/`.** Supporters',
  politicians', letters' and the audit log's pages show a campaign's link.
  If it were in campaigns, politicians would use campaigns, which use
  politicians.
- **The public site may use a feature's logic**: Email your MP finds an MP
  with politicians' (`lib/politicians/mp-lookup.ts`), chooses a campaign
  and drafts the letter with campaigns' (`lib/campaigns/email-your-mp.ts`)
  and sends with letters', and the contact preferences
  page reads supporters' settings. `components/` and the public routes
  aren't features, so the table doesn't hold them, but nothing in `lib/`
  imports them back.

Where a lower module needs something of a higher one, move it down or have
the higher one pass it in, as above. The words follow the same order
("Where the words go", below).

### What every feature stands on

At the top of `_components/`, of `lib/` and of `lib/server/` is only what
stays outside the features: how a staff list and a form are made
(`lib/staff-lists.ts`, `lib/staff-list-filters.ts`, `lib/staff-forms.ts`,
the saved and stored filters), the staff frame's logic
(`lib/staff-sections.ts`), the audit and import logs, small helpers
(`lib/found.ts`, `lib/now.ts`), and the public site's own
(`lib/site-events.ts`). `STAYS` in `tests/checks/staff-components.test.ts`
lists each file, with why. The check fails on a file not on the list, so a
new file goes in its feature's folder, or on the list with its reason.

None of it uses a feature's code, so a change to a feature reaches only
that feature and those above it. `lib/`'s top-level files and `lib/server/`
may import a feature's types, which cost nothing at run time, and nothing
else of it (`belowFeaturesLayer` in `oxlint.config.mts`). What needs to
know every feature sits above them all, in `app/`: the lists with saved
filters are put together in `app/(staff)/staff/saved-lists.ts`, from each
feature's own list. Where one of these files needs something of a
feature, the feature hands it in, or the code moves into the feature: a
form whose reading needs a feature's values is read there
(`lib/asks/forms.ts`), and a list's definition, parser and known values
are its feature's (`lib/<feature>/list-search.ts`,
`filter-problems.server.ts`).

## Where things go

| To add                                   | Put it in                                                                                                                                                                                                                     |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a page                                   | `page.tsx` in its route: its metadata, data loading and the order of its sections, nothing else ("Pages are thin", below)                                                                                                     |
| a component one route uses               | that route's `_components/`, or the nearest `_components/` above the routes that share it                                                                                                                                     |
| a component two routes use               | `components/`: `components/ui/` if it's part of the kit, else the area's folder                                                                                                                                               |
| a staff component                        | its feature's folder, `app/(staff)/staff/_components/<feature>/`; the kit's pieces in `ui/`                                                                                                                                   |
| a component's test                       | beside it: `Component.browser.test.tsx` (`docs/testing.md`)                                                                                                                                                                   |
| a component's gallery example            | beside it: `Component.gallery.tsx`, imported by its group in `app/(sites)/pauseai-uk/(tools)/gallery/_examples/`; outside a staff feature, it may go in the group's file instead (`docs/testing.md`, "The component gallery") |
| example data the gallery and tests share | `Component.examples.ts` beside the component (`LettersTable.examples.ts`)                                                                                                                                                     |
| a staff feature's logic                  | `lib/<feature>/`; its reading and writing of its own tables in `records.server.ts`                                                                                                                                            |
| server-only code                         | a `.server.ts` module ("Where code runs", below), in its feature's `lib/` folder, or in `lib/server/` if it's infrastructure                                                                                                  |
| a Server Action                          | its feature's `actions.ts` (`"use server"`), beside the forms that send it; it calls `requireStaff()` first                                                                                                                   |
| a staff feature's words                  | `lib/<feature>/copy.ts` if anything in `lib/` reads them, else the components' `copy.ts` ("Where the words go", below)                                                                                                        |
| a problem message                        | the `problems` of the feature's `lib/<feature>/copy.ts`; the server's routes', `serverProblems` (`lib/server/copy.ts`); a binding's, its `-copy.ts` beside it                                                                 |
| a public tool's words                    | one copy object in `lib/content/<organisation>/<tool>.ts`, such as `copy` in `lib/content/pauseai-uk/email-your-mp.ts`                                                                                                        |
| content a site shows                     | `lib/content/<organisation>/`: a blog post is `lib/content/pauseai-uk/blog/<slug>.tsx`, a briefing `lib/content/pauseai-uk/briefings/<slug>.tsx`, each listed newest first in its folder's `index.ts`                         |
| a call to an outside service             | its binding in `lib/server/outside-services/`, and its canned answers, its fake, in `lib/server/fixtures/fakes/` ("Outside services", below)                                                                                  |
| a route that needs a URL                 | `app/api/`                                                                                                                                                                                                                    |
| a redirect                               | the organisation's list in `lib/redirects.ts` ("Redirects are the proxy's", below)                                                                                                                                            |
| a scheduled job                          | its function in `netlify/functions/<job>/`, its work in the app, run by `lib/jobs/jobs.server.ts` ("Scheduled jobs", below)                                                                                                   |
| a schema change                          | a new migration in `netlify/database/migrations/` (`docs/development.md`, "Adding a migration")                                                                                                                               |
| a test of one file                       | beside it, named for it: `x.test.ts`, `x.server.test.ts`, `Component.browser.test.tsx`                                                                                                                                        |
| a test of the whole repo                 | `tests/checks/`                                                                                                                                                                                                               |
| a flow a person takes                    | the storyboard, `tests/storyboard/` (`docs/testing.md`, "The storyboard")                                                                                                                                                     |

**Names in a feature's folder drop what the folder says**:
`lib/accounts/session.ts`, not `staff-session.ts`; `lib/letters/lifecycle.server.ts`,
not `letter-lifecycle`. Keep a word where dropping it would leave the name
unclear (`letters-inbox.server.ts`). Where a pure module and a server one
would share a name, the server one keeps it and the pure one is named for
what it holds (`lib/supporters/records.server.ts` and
`lib/supporters/supporters.ts`). Components keep their names.

**Imports** use the `@/` alias for anything outside the current folder.
Inside `app/`, a route reaches the `_components/` folders above it by a
relative path, never by `@/app/`; a staff feature's components reach
another feature's by `../<feature>/`.

## Where the words go

Words are kept apart from the code, in copy objects, so they can be changed
in one file, and components and tests refer to them by name
(`jobsCopy.runs.replaced`), so changing them breaks nothing. A page's own
text may be written in the page.

- **A staff feature's words** are in one object named for it
  (`accountsCopy`), in up to two files. `lib/<feature>/copy.ts` has those
  its logic or server code reads (emails, problems, words a component shares
  with `lib/`). `_components/<feature>/copy.ts` has those only its
  components use, and spreads the first, so a component imports only its
  own folder's `copy.ts`. A feature whose components have no words of their
  own (`asks`) has no components' copy.
- **Words several features share** are `staffVocabulary`
  (`lib/staff-vocabulary.ts`): the kit's (the page title, the trail,
  deleting, a list's search, filters and paging), and the few of the
  domain's that features which can't use one another both read (whether a
  person is in office, the politicians' markers). A feature's words that
  others read are in its own copy, which they import: the houses, nations
  and a politician's fields in `politiciansCopy`, an answer's words in
  `asksCopy`. The staff frame's page names are `shellCopy`
  (`_components/shell/copy.ts`).
- **Words below every feature** are with the code below every feature: the
  import log's `importRunsCopy` (`lib/import-runs-copy.ts`), and the
  problems of the server's routes, `serverProblems` (`lib/server/copy.ts`),
  each outside service's beside its binding (`luma-copy.ts` in
  `lib/server/outside-services/`).
- **The organisation's name and address** are never written into the staff
  pages' words, as the pages are every organisation's
  (`lib/organisations.ts`). A sentence that names it is a function of its
  name, its address or its staff domains, which the caller takes from the
  organisation (`lib/organisation-names.ts`): `staff.organisation` or
  `currentOrganisation()` on the server, `useOrganisation()` in a
  `"use client"` component. `tests/checks/organisation-names.test.ts` fails
  on "PauseAI UK" or "pauseai.uk" in a copy file or a staff component, but
  for the files it lists as PauseAI UK's own.
- **A number in words** goes through `plural()` or `count()`
  (`lib/content/plural.ts`).
- **Words not written yet** are placeholders, starting with the asterism
  (U+2042). `npm run placeholders` fails while one is left, in CI and the
  gate, so none is merged. Netlify's build doesn't run it, so a branch
  with placeholders still gets a deploy preview (AGENTS.md, "Never write
  final copy").

## Where code runs

A module's name says where it runs, wherever its folder is:

- `x.server.ts` runs only on the server, and starts `import "server-only"`.
  Next stops the build if a client component imports it, so a secret or a
  query can't end up in the browser. A module that reads `process.env`, or
  imports the database (`db.server.ts`, `sql.server.ts`), the settings
  (`config.server.ts`) or an outside service's binding, is one of these.
- `x.client.ts` runs only in the browser, as it uses `window`, `document`,
  storage or a canvas when it's called, and starts `import "client-only"`.
  Next stops the build if a server component imports it.
- Anything else runs on both: pure logic, types, words, and components.
  A component has no suffix, `"use client"` or not.

A test is named for what it tests (`x.server.test.ts`). These keep their
names: Next's own files (`page.tsx`, `route.ts`, `instrumentation.ts`),
Server Actions (`actions.ts`, which the browser calls), the gallery's
examples with state (`*.gallery.client.tsx`), `scripts/`, `tests/`,
`netlify/`, the fakes in `lib/server/fixtures/` (the storyboard loads them
outside the site, where `server-only` throws) and `lib/now.ts`, the clock,
which runs on both. `tests/checks/runs-where.test.ts` holds all of this.

The two packages are Next's markers
(`node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md`,
"Preventing environment poisoning"). Vitest gives the tests `server-only`'s
empty module, as they run server code directly.

A file without `"use client"` takes only components and hooks from a
`"use client"` file, never data or a plain function. Next hands the server
a reference to a client module, not its values, so a constant read there
is undefined, and nothing fails until a build renders the page. Data both
sides need goes in a file of its own, such as a gallery example's
`Component.examples.ts` (`tests/checks/client-exports.test.ts`).

## Rules

A rule about which code may import or call what is an Oxlint rule in
`oxlint.config.mts`, or a check in `tests/checks/`, not left to review. A
new rule of that kind gets its check in the same change, and the check's
message says where the code should go instead. Each rule below names what
holds it.

Our own rules are ESLint's `no-restricted-syntax`, with a selector for the
code refused, and its import rules, which Oxlint runs from ESLint's code as
the site's plugin (`oxlint-plugin.mjs`). So they're named `site/…`, as in a
comment that turns one off for a line
(`// eslint-disable-next-line site/no-restricted-syntax -- why`), and
`tests/checks/` tries them on made-up files with Oxlint's command
(`tests/checks/oxlint.ts`).

### Imports

- **Which folders import which** (`LAYERS` in `oxlint.config.mts`):
  - a route imports `components/`, `lib/` and the `_components/` folders
    above it, never another route's;
  - `components/` doesn't import routes;
  - `lib/` imports neither routes nor components, but for `lib/content/`,
    which is partly JSX;
  - nothing in `app/`, `components/` or `lib/` imports `tests/`: what a
    fixture build needs is in `lib/server/fixtures/`;
  - tests, the gallery and the examples beside components may reach
    across.
- **A staff feature imports only the features it's listed with**
  (`FEATURES` in `oxlint.config.mts`, "Which feature uses which", above),
  and what every feature stands on: `ui/`, `shell/`, `components/`, `lib/`'s
  top-level files, `lib/server/`, `lib/content/` and `lib/email-parsing/`.
  `tests/checks/feature-imports.test.ts` tests the rule itself.
- **What every feature stands on imports no feature's code**: `lib/`'s
  top-level files and `lib/server/` import only types from a feature's
  folder (`belowFeaturesLayer` in `oxlint.config.mts`, tested with the rule
  above; "What every feature stands on", above).
- **Only feature folders**: a file at the top of `_components/`, `lib/` or
  `lib/server/` is on `STAYS` (`tests/checks/staff-components.test.ts`;
  "What every feature stands on", above).
- **No import cycles**: no module imports itself, however far round, type
  imports aside (`tests/checks/import-cycles.test.ts`).

### Pages

- **Pages are thin.** A `page.tsx` holds its metadata, its data loading
  (calling `lib/`) and the order of its sections. Markup is in components,
  and logic in `lib/`, where they can be tested. Pages and layouts are
  outside the coverage gate, so they have no branches at all: no `if`,
  `? :`, `&&`, `||`, `??`, `?.`, `switch`, loop, `try` or default value
  (`tests/checks/thin-pages.test.ts`). A page that 404s on a missing record
  calls `found()` (`lib/found.ts`); one that reads a filter from its URL
  calls its list's parser (`lib/<feature>/list-search.ts`); one whose markup depends on state
  renders a component that takes it as props (`LoginForm`).
- **Redirects are the proxy's**, from each organisation's list in
  `lib/redirects.ts`, never a page that calls `redirect()`: on a click
  within the site, such a page shows the layout's header and footer with
  nothing between for a moment (`PAGE_REDIRECT` in `oxlint.config.mts`).
  Nor are they in `next.config.ts`, whose redirects see the address the
  visitor asked for on Next's own server and the one the proxy made on
  Netlify, so they'd behave differently on the live site. A redirect that depends on the
  request (who's logged in, a merged supporter's old ID) is a `lib/` helper
  the page calls first: `requireStaff()` (`lib/accounts/auth.server.ts`),
  `canonicalSupporter()` (`lib/supporters/supporters.ts`). Links within the
  site never lead to one.
- **Metadata** comes from `pageMetadata()` (`lib/metadata.ts`): the social
  preview images and title, and the canonical path. A page's
  `generateMetadata` reuses the page's loader, wrapped in React's `cache()`
  (https://react.dev/reference/react/cache) so it queries once a request.
  So its arguments are an ID or a slug, never an object, which `cache()`
  compares by identity (`lib/server/page-loaders.test.ts`).
- **Staff pages** each call `requireStaff(part)` first, naming the part of
  the staff site's tree they're in (`lib/staff-sections.ts`), as does every
  staff route handler and Server Action (`tests/checks/staff-auth.test.ts`).
  A button used in two parts names the part of the thing it changes.
  `proxy.ts` only checks the cookie exists. A page that shows more to
  staff who may see supporters asks `canSeeSupporters(staff)`.
- **A staff list is defined once**, in its feature's
  `lib/<feature>/list-search.ts`, with `defineStaffList`
  (`lib/staff-lists.ts`): its page, permission, URL parameters, which of
  them choose what it shows, and its sortable columns. From that come its
  URL's types and reading, its sort, its headings and what a saved filter
  keeps. Its parser, beside its definition, says only what each filter
  means; its filter bar's filters (`lib/<feature>/list-filters.ts`, made
  with `listFilters` in `lib/staff-list-filters.ts`) are named by its
  parameters. A list whose filters are kept, saved or by a mailing, has a
  `name`, and says which of a kept filter's values the site no longer
  knows (`lib/<feature>/filter-problems.server.ts`). A list with saved
  filters is one of `SAVED` (`app/(staff)/staff/saved-lists.ts`), and its
  page calls `requireStaff()`, then `openSavedList()`
  (`lib/server/saved-lists.server.ts`) with its feature's own definition of
  the list (`app/(staff)/staff/_components/<feature>/saved-list.server.ts`),
  so it imports no other list's feature. `tests/checks/staff-lists.test.ts`
  fails on a list whose path isn't in a part of the staff site.
- **Notifications' strips are the frame's.** A staff page shows the
  notifications waiting on it only through `Page`: it gives its head
  (`head`) and `strips`, a `PageStrips` of the kinds it names with
  `stripsOnPage()`, or on a record's page `stripsOnRecord()`
  (`lib/email/notify.server.ts`), and the frame puts them under the head.
  `stripsOnPage()` takes every kind whose strips show on the page, as
  `lib/email/notification-kinds.ts` declares them, so leaving one out is a
  type error. Nothing else loads or draws a strip, and no other strip is
  blue with a button, a notification's look
  (`tests/checks/notification-strips.test.ts`), so what a notification
  covers is always said in its kind's words.
- **Layouts own the chrome.** Pages don't render `<Nav>`; their route
  group's layout does, through `SiteFrame` (`tests/checks/site-frame.test.ts`).

### Components

- **Components render their state**, from React state or props, never by an
  effect that finds elements and edits them (`querySelector`, `classList`,
  `setAttribute`, `innerHTML`), which React can render over. Use a ref only
  for an element an effect measures or observes. Oxlint fails on the DOM
  calls in `app/` and `components/`. The few files that still edit the
  page directly are `UNCONVERTED_DOM_EDITS` in `oxlint.config.mts`, to be
  converted, not added to.
- **No scripts in `public/`.** Browser behaviour is a typed `"use client"`
  component.
- **A path to a file in `public/` leads to one.** Nothing in the build
  fails when a picture or PDF the code links to isn't there, and the
  visitor gets a 404, so `tests/checks/public-assets.test.ts` checks each
  path the code names.
- **Write it once.** Pages that share a shape share a component: each
  group's page is `GroupPage` and its content in
  `lib/content/pauseai-uk/group-pages.ts`.
- **Browsers.** The site is built for browsers up to about a year old. In
  older ones it may look a bit off, but every page must stay readable and
  every link and form usable. Use a new feature without asking; flag one
  that would break an older browser.

### Errors

- **A caught error is rethrown or reported** with `problem()`
  (`lib/server/problems.server.ts`), as one of its feature's declared
  problems, with the error. Every way out of a catch reports first: an
  early `break`, `continue` or `return` for one kind of error loses it
  however often it happens. A Server Action that catches an error so that
  its page carries on keeps it with `keepCaught()`
  (`lib/oversight/errors-seen.server.ts`), as Next would have had it been
  thrown.
  - **A feature declares its problems** in its copy file, with
    `defineProblems()` (`lib/problems.ts`): each one's name, and its
    sentence, written from its values.

    ```ts
    export const letterProblems = defineProblems("letters", {
      copyNotSentYet: (p: { letter: number }) => `The copy of letter ${p.letter} couldn't be sent`,
    });
    problem(letterProblems.copyNotSentYet({ letter: id }), error);
    ```

    What's kept is the problem's code (`letters.copyNotSentYet`), its
    values, its sentence and the error's own words. The code is what tells
    one problem from another, so the same thing going wrong for the next
    letter isn't new, and rewording a sentence changes nothing. Renaming a
    problem, or its feature, makes it a new one.

  - **A problem's values are IDs, counts and fixed codes**, never a
    private person's name or address, so nothing kept with a problem
    names anyone, and erasing a person leaves nothing behind in one. The
    types refuse plain text. Text that's public, such as a politician's
    name, goes through `publicText()`, an outside service's ID for
    something through `outsideId()`, and the staff mailbox a problem is
    about through `staffAccount()`, so each place that keeps text can be
    found. What a service said of something, which may quote anything, is
    handed to `problem()` as the error, and kept as the error's words.
  - `problem()` takes only a declared problem, so nothing reports a
    sentence written in place. `tests/checks/declared-problems.test.ts`
    fails on two features declaring under one name, and on a declared
    problem nothing reports.
  - **Sending something a run has taken** goes through `sendWithCare()`
    (`lib/email/send-with-care.server.ts`), which handles the two ways it
    goes wrong: one that never went is put back and reported, and one that
    went but couldn't be marked sent is reported and left as taken, never
    sent twice. A letter of any kind goes through `sendLetterVia()`
    (`lib/letters/lifecycle.server.ts`), which is built on it.
  - During a job's run (`asRun()` in `lib/server/import-runs.server.ts`),
    the problem is kept on the run, shown on the job's page and emailed to
    staff once, until a run goes right.
  - **A problem is red or amber** on the run that reports it. Red means
    the job isn't doing its work, as when Gmail refuses an inbox; amber
    means it did its work and left something for staff to tidy, as a
    contact's badly formatted phone number. A feature names its amber
    ones, and the rest are red:

    ```ts
    export const jobProblems = defineProblems("jobs", { … }, { amber: ["civicrmNumbersUnread"] });
    ```

    A run with a red problem says "Not working", in red, on its job's
    page, and counts towards the health check going bad
    (`docs/operations.md`, "The health checks"). One whose problems are
    all amber says "Problems", in amber, and doesn't.

  - Outside one, as in a form or a webhook, it's kept as an error, as a
    thrown one is: on the Errors page, and emailed to staff when new
    (`lib/oversight/errors-seen.server.ts`; `docs/domain-concepts.md`,
    "Errors"). So a thrown error needs no catch to be noticed.
  - Nothing in the site's code uses `console`, which reaches only
    Netlify's logs (`CONSOLE_RULE` in `oxlint.config.mts`). What isn't a
    failure is written there with `note()`, beside `problem()`. A failure
    that's only noted, because something else will report it, is listed
    with why in `tests/checks/problem-reporting.test.ts`.
  - An error is said in words with `describeError()`, which keeps its
    cause: `String(error)` and `${error}` drop it.
  - **An error kept in a column is kept with `keptError()`**, beside
    `describeError()`: its words, and when an outside service failed,
    which service, what kind of failure, its status and the service's own
    code. So what reads the column asks the kind, and never reads the
    words to tell a rate limit from an outage. The column is JSON:
    `import_runs.failure`, `luma_events.guests_failure` and
    `hosts_failure`, `mailings.wait_failure`. Each stands beside a text
    column with the words alone (`error`, `guests_error`, `hosts_error`,
    `wait_said`), which older rows have in its place. Nothing writes
    words there. Oxlint keeps `describeError()` to the
    few files that put an error's words somewhere a person reads them
    (`DESCRIBE_ERROR_IMPORT` in `oxlint.config.mts`); `note()` takes the
    error itself.
  - `tests/checks/caught-errors.test.ts` (which names its few catches that
    answer a question rather than carry on past a failure) and
    `problem-reporting.test.ts` hold these, in the code where jobs and
    requests run (`tests/checks/server-code.ts`).
- **Every layout has an error page beside it**, an `error.tsx`, so a page
  that throws, or whose Server Action does, keeps the header and footer, or
  the staff navigation, and offers to load again: `ErrorMain`
  (`components/layout/`) on the public pages, `StaffError` on the signed-in
  ones. Only an error in the root layout itself reaches
  `app/global-error.tsx`, which replaces the whole document
  (`tests/checks/error-pages.test.ts`).
- **A save from an event goes through `useSave`** (`components/ui/`): a
  box that saves as it's ticked, a button that sends, anything that calls
  the server outside a form's own action. It says when the save has
  failed, for the component to say so where the person is looking, and
  tells the site of what the browser threw. Without it the failure
  replaces the page, or shows nothing. Oxlint refuses an async function
  written in place as an event's handler or handed to a transition
  (`SAVE_RULES` in `oxlint.config.mts`). What happens to what was changed
  depends on what it is:
  - **A choice that saves as it's made**, a tick box or a switch, shows
    the choice at once and goes back if its save fails, so it always ends
    up showing what's saved, and trying again is one click. It uses
    `useSavedChoice`, beside `useSave`, which does that.
  - **Something typed and then sent**, a note or a reply, keeps what was
    typed and stays open, saying it wasn't sent.
- **A form's server code answers one shape** (`lib/form-result.ts`),
  whether it's a route or a Server Action: `{ ok: true, … }` with what the
  form needs next, or `{ ok: false, reason }`. The reason is a code, one
  of a fixed set, such as `"not-found"`, never a sentence, which the types
  hold (`Code`). The component that shows the form says it in words from
  its own feature's copy, so no wording is chosen in the server's code.
  - A form that says what's wrong beside each field answers `fields` too,
    each with a code (`RefusedFields`), as the march sign-up does.
  - A route answers a refusal as 200: it's an answer. Any other status is
    the server having gone wrong.
  - **The browser asks the site's own routes through `lib/ask-server.ts`**
    (`getJson()`, `postJson()`, `getBytes()`), which throws on an answer
    that isn't ok, so no form takes a failure for an answer. Oxlint
    refuses `fetch()` anywhere else in the browser's code (`FETCH_RULE` in
    `oxlint.config.mts`).
  - The spam check refuses with a reason of its own (`SpamReason`), said
    in the words of `lib/content/spam-check.ts`, whichever form it guards.
- **A staff Server Action answers that shape or redirects**, and never
  returns quietly. Input it can't use is one of three things, each handled
  its own way:
  - **A field the form fills in itself is missing or malformed**, such as
    a record's `id` that isn't a number, or an argument a component passes
    that isn't what it passes. Staff can't cause that by typing, so it's a
    bug in the form or a request made up. The action throws, after
    `requireStaff()`, and it's kept as an error. The readers in
    `lib/staff-forms.ts` throw for these (`ownId()`, `ownText()`), as do
    those a feature builds on them (`askFrom()` in `lib/asks/forms.ts`),
    so an action can't forget to check.
  - **Staff typed something the form can't take**, such as a name that's
    only spaces. The action answers a reason, such as `"blank"`, and the
    form says so under the field.
  - **The thing has gone since the page loaded**, such as a filter someone
    else deleted. The action answers `"gone"`, having refreshed the page
    (`refreshStaff()`), and the page says so at its top.
    Deleting what's already gone is done, and says nothing.

  A staff action refreshes pages with `refreshStaff()`
  (`app/(staff)/staff/_components/ui/refresh-staff.ts`), never
  `revalidatePath()` itself: it refreshes every staff page, the sidebar's
  counts too, which the signed-in layout draws above any one page, and
  any public page it's given (`tests/checks/staff-refresh.test.ts`).

  A visitors' form never throws on bad input: bots post anything, and a
  refusal there is the form working.

  Every Server Action, a visitors' form's too, declares what it answers
  where it's written: `Promise<FormResult<…>>`, or `Promise<never>` for
  one that always redirects. Oxlint refuses any other (`ACTION_RULE` in
  `oxlint.config.mts`), so the result isn't behind a type's name of its
  own, though its reasons can be.

- **A staff form that sends a Server Action is a `ResultForm`**
  (`app/(staff)/staff/_components/ui/ResultForm.tsx`), never a plain
  `<form action>`, which Oxlint refuses in the staff pages
  (`STAFF_FORM_RULES` in `oxlint.config.mts`). It's built on
  `useFormResult` (`components/ui/useFormResult.ts`), which is
  `useActionState` with the failures caught.
  - It takes the feature's words for each reason (`says`), and says a
    refusal where its `<Refusal />` is: under the field it's about, or
    under the button of a form with no field. Every `ResultForm` has one,
    which the same rules check.
  - A text field of one that isn't held in state is a `RefusedTextInput`
    or `RefusedTextArea`. React empties a form's fields once its action
    ends, and these keep what was typed when the form wasn't done. One
    the refusal is about names the reasons that are its (`wrong`), and is
    marked wrong (`aria-invalid`) while the form is refused for one.
  - A reason in `atTop`, which is `"gone"`, is said at the top of the page
    instead (`RefusalPlace`, in the signed-in layout), as the page catching
    up often takes the form away. It stays until a form is next sent or
    the address changes.
  - An action that throws, or never arrives, is said under the button too,
    in the kit's own words, where a plain form loses the whole page to the
    error page.
  - What isn't a form, such as a box that saves as it's ticked, calls its
    action through `useSave` (above), and reads the same shape from it.
- **An outside service fails in one way, as an `OutsideFailure`**
  (`lib/server/outside-services/outside-failure.server.ts`). Whatever a
  binding throws is one, or its own subclass of it (`GmailError`,
  `PostmarkError`, `WhatsAppRequestError`), with the same fields
  whichever service it was: the service, the kind (`unreachable`,
  `timeout`, `refused`, `rate-limited`, `unauthorised`, `not-found`), the
  status, the service's own code and words, and how long to wait.
  - A caller asks the kind (`error.kind === "rate-limited"`), or a field
    the binding set, and never reads an error's words to decide what to
    do. Where a service says something only in its message, such as the
    addresses Postmark names as inactive, its binding reads the message
    and sets a field.
  - `outsideFetch` takes the service's name. It throws an
    `OutsideFailure` when there's no answer: `unreachable`, or `timeout`
    once `OUTSIDE_TIMEOUT_MS` has passed, unless the call sets its own
    limit, so a run whose service hangs gets to record its failure before
    Netlify stops the function. An answer that isn't ok it hands back,
    for the binding to throw with `refusal()`. A request that's safe to
    repeat can ask for `retries` after a 429 or a 503.
  - A key of ours that isn't set is one too (`notSet()`), of kind
    `unauthorised`, and so is a body that isn't JSON (`outsideJson()`).
  - **Code that carries on without a service** uses `orFallback()`
    (`fallback.server.ts` there): it reports the failure as a problem and
    gives a fallback, an empty list or `null`. It catches only an
    `OutsideFailure`. Anything else thrown is a bug of ours, and is thrown
    on to the Errors page, never reported as the service being down.
  - Three rules hold these. Oxlint refuses `throw new Error(…)` in a
    binding (`OUTSIDE_THROW_RULE` in `oxlint.config.mts`).
    `tests/checks/error-text.test.ts` fails on a caught error's `.message`
    or `.name` being read, and on `as Error`, outside the bindings. And
    `tests/checks/caught-errors.test.ts` lists the files with a `catch` of
    their own (`OWN_CATCHES`): a new one uses `orFallback()` or
    `sendWithCare()`, or lets the error be thrown, or its file joins the
    list with why.
- **Oxlint holds the rest**, with the types (`TYPED_RULES` and
  `TYPED_SITE_RULES` in `oxlint.config.mts`), and the type check one
  (`scripts/typecheck.mjs`):
  - A promise nobody waits for says so with `void`, and one isn't handed
    to something that takes none, such as a timer. Nor is one used where
    its value was meant, as in `Boolean(promise)`, which the type check
    refuses, as no lint rule can.
  - What's thrown is an `Error`, and one thrown in place of another names
    it as its `cause`.
  - What a `.catch()` is handed is `unknown` until it's checked.
  - A `switch` over a set of codes handles every one, or has a `default`.

### Server code

- **Outside services** (Luma, Postmark, Gmail, WhatsApp, CiviCRM, Stripe
  and the rest) are each called from one binding in
  `lib/server/outside-services/`, through `outsideFetch`
  (`outside-fetch.server.ts` there), so tests and fixture builds can answer
  instead (`docs/testing.md`, "Mocking"). The binding hands `outsideFetch`
  its service's fake (`lib/server/fixtures/fakes/`), so a change to one fake
  reaches only the flows that call that service. Oxlint fails on importing
  `outsideFetch` elsewhere, `fetch()` in server code, a network module, HTTP
  client or SDK (`NETWORK_IMPORTS`), and a service's API host outside its
  binding (`SERVICES`, where a new binding's host goes).
- **Email** goes out only through `sendWith()` (`lib/email/email.server.ts`),
  which skips blocked addresses and records each send
  (`docs/domain-concepts.md`, "Email"). The site's code calls it as `send()`
  (`lib/email/sending.server.ts`), and staff notifications call it
  directly (`lib/email/notifications.server.ts`). Oxlint lets only
  `lib/email/email.server.ts` import Postmark's and Gmail's sending.
- **Reading email** is all in `lib/email-parsing/`: addresses, MIME,
  subjects, bounces, quoted mail, a plain text's links. A message is read
  from its HTML when it has any (`html-text.ts`, with `htmlparser2`), as
  that's what its writer and reader saw, written out as plain text so the
  rest reads both alike; otherwise from its plain text.
- **Never jsdom.** Netlify runs the server on AWS Lambda, whose Node starts
  with `--no-experimental-require-module`, so it refuses `require()` of an
  ES module
  ([AWS's docs](https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html#nodejs-experimental-features)).
  Next keeps some packages out of the server's bundle and Node loads them
  (`node_modules/next/dist/lib/server-external-packages.jsonc`, and
  `serverExternalPackages` in `next.config.ts`), so one of those that
  `require()`s an ES module fails on Netlify, though it loads on any other
  Node. jsdom is one. To parse HTML into a document, as Readability needs,
  use linkedom, which is bundled (`lib/press/page.ts`); to read HTML as
  text, `htmlparser2`. Oxlint fails on importing jsdom, and
  `tests/checks/lambda-require.test.ts` loads each of our packages that
  Next leaves out of the bundle with Lambda's flag on.
- **The database** is reached only through `lib/server/db.server.ts`, the
  one file that imports the driver, Postgres.js (`postgres`), or reads
  `NETLIFY_DB_URL` (Oxlint). Queries
  are plain SQL. One built from parts, such as a list's filters, uses the
  `sql` tagged template (`lib/server/sql.server.ts`): each `${value}` is a
  parameter, conditions compose with `sql.and`, `sql.or` and `sql.where`,
  and text that isn't a value goes in with `sql.raw`. Never count `$n` by
  hand. Tables follow "SQL", below.
- **Migrations** are new files in `netlify/database/migrations/`, which
  Netlify applies before each publish. Each is backward compatible (expand,
  then contract), works with or without a transaction, and is never
  edited once pushed (AGENTS.md, "Migrations are fixed once pushed";
  `docs/development.md`, "Adding a migration"). A change to what tables
  hold or how they relate is planned with the person you're working with
  before its migration is written (AGENTS.md, "A new data structure gets a
  plan first").
- **A letter's status** changes only through `transition()`
  (`lib/letters/lifecycle.server.ts`): one statement that moves letters
  from the statuses it's allowed from and logs each one's event, so two
  runs can't both take a letter. The statuses and their sets (`ARRIVED`,
  `NEVER_WENT`) are in `lib/letters/status.ts`, and a query asks for a set
  with `statusIn()`. Every letter is sent by `sendLetterVia()` with a
  channel (`lib/letters/channels.server.ts`): a new way to send is a
  channel.
- **Settings** come from `config` (`lib/server/config.server.ts`), which
  gives each environment variable one shape: an address trimmed and
  lowercased, unset and empty both undefined. Nothing else reads
  `process.env` (`PROCESS_ENV_RULE` in `oxlint.config.mts`), but
  `lib/server/db.server.ts`, `lib/now.ts`, `lib/organisations.ts` and the
  fakes in `lib/server/fixtures/`.
- **Links to the site** in emails and redirects are built with
  `siteUrl(path, request)` (`lib/site-url.server.ts`) on the deploy's own
  address, never from a request's URL or Host, which on Netlify are
  another host or anyone's to set (Oxlint). The link is at the address of
  the organisation the work is for ("Organisations", below). Links in pages
  are relative.
- **Scheduled jobs** all run in one Netlify background function,
  `netlify/functions/run-job-background/`, which POSTs to `/api/cron/<job>`
  with `CRON_SECRET`, saying who started the run, and again while the job
  has more to do, for up to 15 minutes (`netlify/scheduled.ts`). Each job's
  scheduled function, in its folder in `netlify/functions/`, only starts it,
  and so does the job's button on its page, as the staff member
  (`lib/jobs/start-job.server.ts`), so the button answers at once. A build
  without Netlify's functions, such as a local or fixture one, runs a
  button's job itself, after answering. The work stays in the app:
  `lib/jobs/jobs.server.ts` says what runs each job, and runs it as a run of
  the import log (`tests/checks/cron-runs.test.ts`). Each is a job on
  `/staff/admin/scheduled-jobs` (`docs/domain-concepts.md`, "Imports").

### Organisations

The site serves more than one organisation, each with its own public site,
staff pages and data (`lib/organisations.ts`). The staff pages are one set
of pages, which every organisation that has any shares. What each has, and
how its pages differ, is in its entry there: its address, country, time
zone, staff domains, the parts of the staff pages it has, and what's at
the top of them. "Each organisation's rows", under "SQL" below, is how its
data is kept apart.

- **No code asks which organisation it is.** It reads a setting of the
  organisation's, or asks whether it has a part (`hasPart()`), so a new
  organisation needs only its entry. `tests/checks/organisations.test.ts`
  fails on code outside `lib/organisations.ts` that compares an
  organisation, its id or its name.
- **Which organisation is always handed in**, never found from a global.
  On the server it's `staff.organisation`, from `requireStaff()`, or
  `await currentOrganisation()` (`lib/server/organisation.server.ts`): the
  one whose address the request was made to, or the one a job's run or a
  webhook's call was given with `inOrganisation()`. A `"use client"`
  component asks `useOrganisation()` (`components/layout/Organisation.tsx`),
  which the staff pages' layout fills (`StaffShell`). Outside it, as in the
  component gallery, it gives PauseAI UK. Pure code, such as a copy file or
  a formatter of dates, takes the organisation, or the setting it needs,
  as an argument.
- **Its parts decide what its staff pages have.** `requireStaff(part)`
  answers 404 for a part the organisation hasn't. A person's ticks open
  only the parts it has (`permissionsAt()`), which is what `Staff.permissions`
  holds, so the sidebar, the dashboard and every `canOpen()` follow. The
  Accounts page offers its tree alone (`treeOf()`). Code that reads
  `staff_permissions` itself, as who deals with what does, passes the
  ticks through `permissionsAt()` first.
- **Its jobs are listed in its entry** (`jobs`), one by one, or as every
  job but those it names: a job reads an outside service with the
  organisation's own account there, which having a part of the staff pages
  doesn't say. The schedule starts a job for each
  organisation that lists it (`organisationsRunning()` in
  `lib/import-runs.ts`), its route refuses any other, and the Scheduled
  jobs page shows those alone (`jobsOf()`).
- **Its look on the staff pages is its accent and its logo.** The layout
  names the organisation on the box around the pages (`StaffShell`,
  `data-organisation`), and `styles/tokens.css` has each one's accent
  tokens. The sidebar draws its `staffTitle`: a mark and its name in
  words, or a picture of its name, with the mark for the folded sidebar
  (`StaffNav`). The staff pages' design is otherwise the same for every
  organisation. A picture every organisation's staff pages show, such as a
  job's icon, is in `public/shared/images/`, which the proxy serves at each
  one's address.
- **Its public site is in folders named by its slug**: its pages in
  `app/(sites)/<slug>/`, its content in `lib/content/<slug>/` and its
  files in `public/<slug>/`, by kind there: `images/`, which has its icons
  too, `pdfs/`, `videos/` and `data/`. What two sites share is beside the
  folders: the marches' sections in `app/(sites)/_components/`, which read
  no organisation's content ("The march sign-up", below), the words
  of components any site or the staff pages use, such as the spam check's
  and `plural()`, at the top of `lib/content/`, and the pictures every
  organisation's staff pages show in `public/shared/images/`. A file's
  address from before the organisations had folders, such as `/images/…`
  or `/pdfs/…`, redirects to the same file where it is now
  (`lib/redirects.ts`).
- **Its address.** `proxy.ts` answers a request to an organisation's
  address from that organisation's folder: `pauseai.uk/donate` from
  `/pauseai-uk/donate`, and `aitreaty.now/` from `/ai-treaty-now`, so
  whatever isn't the organisation's own is its 404 (`pathInApp()` in
  `lib/site-hosts.ts`). Its other addresses, such as with www, redirect to
  its own. The staff pages are at `/staff` where it has any
  (`hasStaffPages()`). The API's routes that are no one site's, the
  webhooks, the health checks and the browser's reports, are at every
  address (`EVERY_ADDRESS` in `lib/site-hosts.ts`), and the rest, behind
  PauseAI UK's pages, at PauseAI UK's (`servesApi()`). An
  address that is no organisation's, such as a deploy preview's or a local
  server's, serves PauseAI UK's pages at the top, each other
  organisation's under its folder (`/ai-treaty-now`), and PauseAI UK's
  staff pages.
- **A build on fixture data** has one address, so a request says which
  organisation's address to answer it as in a header (`FIXTURE_HOST_HEADER`
  in `lib/server/fixtures/fixture-env.mjs`, read by `requestHost()`). No
  other build reads it. The storyboard's flows set it with `visitAs()`
  (`tests/storyboard/organisation-steps.ts`), and `npm run serve` gives each
  organisation a link of its own that adds it.
- **Its country decides how what people type is read**: a phone number
  with no country code (`phoneNumber()` in `lib/phone.ts`) and a postal
  code (`postalCode()` in `lib/postal-codes.ts`), and how the staff pages
  write each. The caller hands the organisation's `country` to both.
- **Its other parts show on Supporters only where it has them.** The
  supporters list and a supporter's page show events, letters to MPs, an
  MP and broadcasts, and filter by them, where the organisation has the
  part each comes from (`supporterShows()` in
  `lib/supporters/supporters.ts`).
- **A part is generalised when a second organisation gets it.** The staff
  pages were written when PauseAI UK was the only organisation, so a part
  can still hold what is PauseAI UK's alone. Some of it is logic, such as
  MPs and constituencies, the three topics a person can hear about, and
  who an email is from. Some of it is words, such as "written to their MP".
  Before a part is added to another organisation's `parts`, go through its
  pages, its logic and its copy, and make each such thing the
  organisation's own: a setting in its entry, something the caller hands
  in, or words that are a function of the organisation. An import from
  `lib/content/pauseai-uk/` in a feature's logic or components marks one
  to look at. A part no other organisation has is left as it is.
- **Its keys to outside services are its own**, pasted into its Keys page
  (`admin/keys`) and kept in `organisation_keys`, encrypted with
  `ORG_KEYS_KEY` (`lib/keys/keys.ts`,
  `lib/server/organisation-keys.server.ts`). Code asks for one with
  `organisationKey(service)`, never from `config`. Which services its page
  asks for follows from its jobs. An organisation whose entry says
  `environmentKeys` falls back on the environment's key for a service it
  has none pasted for. Luma's key and webhook secret are kept this way. A
  public page that reads Luma, such as the events list or a march's count,
  names its organisation rather than reading it from the request, so it
  can still be built ahead of time, and leaves Luma out if the key can't
  be read (`lumaKeyForPage()`), rather than failing the build.
  Luma's webhook is at every organisation's address, and the secret that
  signed a call says whose it is, whichever address it came to.
- **Its places are looked up only where its country's are**
  (`looksUpPlaces()`): a UK postcode and town at postcodes.io. A US ZIP
  code's place is in the list the postal codes job loads, and so is the
  supporters list's Near filter's. A town given with its state is found
  in that list too (`lib/supporters/places.server.ts`). A place's region, a UK nation or a US
  state, is kept as its code in `postcode_places` and `named_places`'
  `region` column, and the staff pages name it, and label its filter, by
  the country (`regionsOf()`, `lib/content/regions.ts`). A supporter's page shows
  them on a map of the country (`lib/supporters/country-map.ts`).
- **Its events are its own calendar's.** Who owns one when nobody has
  chosen, and what its calendar's tags mean, are in its entry (`events`):
  its default owner and the rules by place, its tags for events held
  online and for big events, and the words for each place tag. PauseAI
  UK's place words are its local groups' too, one list
  (`lib/content/pauseai-uk/place-words.ts`). A calendar with no tags isn't
  tagged, and an event there with none isn't missing one. One thing is
  still PauseAI UK's: `supporter_place` names its tag Big events, whose
  events don't place those who registered for them. An event's times are
  in its own zone, from Luma, which they name where it isn't the
  organisation's (`staffClock()` in `lib/staff-time.ts`), on the Events
  pages and in the supporters list's Event filter.

### Naming and data

- **Names say which one.** There will be many campaigns, letters, imports
  and statuses, so an exported name for one of them names it
  (`SOBEL_BILL_CAMPAIGN`, `ControlAiImportResult`), and a generic name
  (`Signatory`, `ImportRun`) is for the one thing all of them share. No two
  exports share a name. Pass the data (an MP's statuses) rather than
  unpicking one case of it at the call site, so the next campaign doesn't
  widen the call site too.
- **Personal data changes the privacy record.** A change that adds, copies
  or uses data about a person, or adds a processor, updates
  `docs/data-protection.md` and the privacy policy in the same change, and
  a plan for one says what it does to both, and to erasure, first.
- **Comments describe the code as it is** ("Comments", below), and nothing
  references `plans/`.

## Comments

A comment describes the code as it stands, to someone reading it for the
first time: what it does and why, never its history (what it replaced,
what changed, which plan brought it), which is for commit messages.

- **No measurement that goes out of date.** "A fifth of the MPs" or "1790
  of 1880 tests" is wrong after the next import or run, and nothing checks
  it. Write the lasting claim ("most MPs have no reply yet") and put the
  figure in the commit message. A number the code fixes, such as a
  threshold the next line compares against, is fine.
- **Explain once, where the thing is defined.** Elsewhere, one line that
  names it is enough; copies at each call site drift apart.
- **Tests comment the fact a fixture pins, not the fixture.** "Two MPs
  share a surname, so the match has to use the constituency", not "an MP
  list with a second Smith in it". The reader needs to know which property
  of the data the test depends on, to keep it when they change the
  fixture.
- **A comment about code somewhere else is checked from both sides.**
  Whichever side moves can break it. If they no longer match, the comment
  has the bug: fix it in the same change, or delete it.
- **A reference in the docs has to lead somewhere.**
  `tests/checks/doc-references.test.ts` fails on a path in backticks, in
  any Markdown file, that isn't in the repo, and on a heading or bold
  lead-in a doc is cited by that it doesn't have, in Markdown or a
  comment. So name a file by its whole path from the top of the repo, and
  cite a heading in its exact words. Plans and investments may name files
  they propose.

Keep comments short: readers skip a long one whole, including the part
that mattered. Do give the reason for anything a reader might simplify
away, such as an order that isn't obvious or a workaround for a quirk.
"Rather than" contrasts two options a reader could pick today ("a fixed
height, not max-height, so a small photo still scales up"), never the code
with what it used to be.

## SQL

Every rule that can be stated in the schema is stated there, so nothing has
to clean up after bad rows.

- **Constrain everything.** Every reference to another row is a foreign key
  with the `ON DELETE` rule that fits. A fixed set of values is `text` with
  a `CHECK (… IN (…))` list, not an enum type. A rule between columns is a
  `CHECK` too: `(status = 'failed') = (error IS NOT NULL)`. A row that
  points at one of several tables has a nullable foreign key column for
  each and `CHECK (num_nonnulls(…) = 1)`, not a `(source, source_id)` pair
  of text. A `CHECK` depends only on the row's own columns, never `now()`
  or another table.
- **Addresses are lowercased in the row** when our own code writes them
  (`CHECK (address = lower(address))`), so equality is plain `=`.
- **History tables are insert-only** (`audit_log`, `email_problems`,
  `letter_events`). The current state is derived from them, or kept in a
  second table written in the same transaction (`email_blocks`).
- **Names sort in English order**: `ORDER BY n.name COLLATE english`, a
  collation of ICU's British English (migration 0109). The database's
  collation, `C.UTF-8`, puts capitals before lower case and accented
  letters after z. Views use the name columns, so Postgres won't
  change their collation, and each sort says it instead, in the query or
  in a sortable list's map of columns (`name: "n.name COLLATE english"`).
  `tests/checks/name-sorts.test.ts` fails on one that doesn't. A list
  sorted in TypeScript compares text with `Intl.Collator(STAFF_WORDS_LOCALE)`
  (`lib/staff-vocabulary.ts`), not `<`,
  which also sorts by character code; the check can't see those.

### Each organisation's rows

The site serves more than one organisation (`lib/organisations.ts`), from
one database. Every row belongs to one, by its `org_id`, and Postgres's
row-level security limits each query to its organisation's rows.

- **Every query is one organisation's.** `query()` and `transaction()` in
  `lib/server/db.server.ts` start each transaction by naming the
  organisation (`app.org`) and switching to the role the policies apply to,
  `site_queries`. A request's organisation is the one whose address it was
  made to (`organisationFor()` in `lib/site-hosts.ts`). Work outside a
  request, such as a job's run or a webhook's call, is given its own with
  `inOrganisation()` (`lib/server/organisation.server.ts`); without one,
  `db.server.ts` throws before sending anything. Unit tests run as PauseAI
  UK unless they say otherwise.
- **A new table gets the column, its default and its policy**, as
  migration 0197 gives every table, and `tests/checks/database.test.ts`
  fails until it has them. Inserts don't name `org_id`: the default fills in
  the transaction's organisation. The exceptions are `organisations`, and
  the person (`staff_accounts`). A login is at one organisation's address,
  so a session (`staff_sessions`) is that organisation's.
  `errors_seen`'s `org_id` may be null, for an error that's every
  organisation's.
- **Keys are unique within an organisation.** A unique key on a typed value
  or an outside service's id, and a foreign key, includes `org_id`, as its
  last column, and an upsert names it: `ON CONFLICT (email, org_id)`.
- **A view is `security_invoker`**, so the policies apply through it. A
  materialised view can't have a policy: `supporters_list_all` keeps every
  organisation's rows, and the site reads them through the view
  `supporters_list`, which keeps the transaction's.
- **An index on a worked-out value**, such as `lower(email)`, isn't used for
  a query a policy limits, as Postgres won't run the function before the
  policy. Look rows up by a column Postgres fills in
  (`GENERATED ALWAYS AS (lower(email)) STORED`), with a plain index, in a
  view as much as in a query.
- **A migration that inserts rows names the organisation**, as none is set
  while migrations run, and they run as the owner, whom the policies don't
  limit.
- **`queryAsOwner()`** sees every organisation's rows, for tests' and
  scripts' housekeeping. `tests/checks/database.test.ts` fails on it in
  the site's code.

### How fast a query has to be

Most tables here stay small (staff accounts, import state, a few hundred
MPs), and most queries look rows up by a key that's already indexed. Those
need no thought. Two kinds of query do need it, and get it when they're
written:

- **One a page runs on every view, over a table that keeps growing**
  (`audit_log`, `letters`, `luma_guests`, `supporters`, `import_runs`). It
  reads only the rows it shows: an index on what it filters by, or a
  `LIMIT`. A field inside `jsonb` details gets an expression index, partial
  to the rows it applies to. The index is written exactly as the query
  writes the expression, casts included, or Postgres won't use it
  (`audit_log_status_sets`, for a politician's history).
- **One that builds a row for each of many things from several sources**
  (a list of supporters, each with their name, emails, counts and latest
  activity). It groups each source once and joins the results, rather than
  running a subquery per column for every row (`supporters_summary`).
  Subqueries over views of views, once per row, are what the planner prices
  highest. A list sorted or filtered by a value such a query works out
  can't use an index on that value. So keep the query's rows (a
  materialized view, as `supporters_list`) and read the kept rows. And
  take the page's rows before building their columns, or the columns are
  built for every row the sort reads.

For either, check it before calling it done, on a database filled to about
the size the real data will reach in a year:

```bash
npm run query-costs -- --full-size lib/politicians   # the tests that run the query
```

It fills a database once (`scripts/query-costs-full-size.sql`), analysed
as production's tables are, and runs the tests named on copies of it,
keeping its rows, so the query is planned as the code builds it. It runs
them a file at a time, so each time is the statement's own, with their
output in `tmp/query-costs/tests.log`. Tests written for an empty database
fail there, but their queries still run. It lists each statement over
50 ms, with its plan: each step, the rows it gave and its time. Some are
the tests' own, such as an `UPDATE` with no `WHERE`, which the page never
runs. A query should read an index rather than scan the
whole table, and take milliseconds. A new table that keeps growing, or a
new kind of row a page looks up by its details, gets rows in the fill.

Also look at the planner's cost on a fresh, never-analysed database, which
is what the tests' databases are. Autovacuum is off for their tables
(`withoutAutovacuum()` in `scripts/fresh-database.mjs`), so none is
analysed part-way through a slow run: with some tables analysed and the
rest not, Postgres can price a query a hundred times higher than with
either. Above a cost of 100,000
(`jit_above_cost`), Postgres compiles the query first where it has JIT, as
CI's image does. Compiling can take seconds for a query that runs in
milliseconds. The dev container's Postgres has no JIT
(`pg_jit_available()` is false), so a query too costly for CI still passes
there, and the cost is the only warning.

So the node tests price every query they run, those inside a PL/pgSQL
function too, which Postgres plans separately, and a test that runs one
over the threshold fails, naming it (`tests/query-costs.ts`). `npm test`
ends by saying how many it priced and the costliest. auto_explain sends
each plan back to the test's connection, which takes a Postgres that lets
the tests' user load it as a connection opens: a superuser, as the
checkout's own server and `db-test` have. The storyboard's pages run their
queries on fresh databases too, in the site's own server, out of the
tests' sight:
`npm run query-costs -- --storyboard` runs the flows on a fixture server of
its own and lists theirs. It builds into `.next`, as `npm run test:storyboard`
does, so run one at a time in a checkout. Run it when a flow is slow or
times out in CI and passes here, or before pushing a change to a query a
page runs that no test does.

The symptom is a test that times out in CI and passes in the dev container
in milliseconds. The fix is a query the planner prices lower, not turning
JIT off. Postgres prices views of views of unions in the millions, however
few rows they hold. What brings the cost under the threshold:

- Grouping each source once and joining, not a subquery per row:
  `supporters_summary`, the newest email in `supporters_list`, and first
  seen for every supporter (`refreshSupporterFacts()`).
- Building a page's columns after taking its rows, and counting apart from
  the page (`listSupporters()`).
- For a few rows worked out from the views, a PL/pgSQL function that looks
  each up by ID in a loop, declared with a small `ROWS`, so the outer query
  is planned as if there are few (`supporters_added()`).
- Finding whose an address is from `supporter_links.matched_value`, which
  has an index, and their name from `supporters_list`, not from
  `supporter_identity`, the union of every source (the blocked emails'
  `BLOCK_SUPPORTERS`).

Before each migration, `migrate()` (`scripts/db-migrate.mjs`) analyses
every table Postgres hasn't analysed yet, as autovacuum has analysed a live
database's tables. So a migration that builds a view over the tables is
planned as production plans it, and isn't priced in the hundreds of
thousands on a fresh test database.

Beyond that, no speculative indexes. An index costs every write to its
table, and is easy to add later, when a query that's actually used turns
out slow.

## Styling

The look itself (colours, type, buttons, cards) is in
`docs/style-guide.md`. Look in the component gallery before writing a
component or CSS: the piece may exist, or need only a variant.

- **Global CSS is two files**, which the root layout imports and nothing
  else does: `styles/tokens.css` (the fonts, the compact density, and every
  colour, width, shadow, space, type size and corner as a variable) and
  `styles/base.css` (the reset, element defaults, scrolling, `.container`
  and `.inline-link`).
- **A component owns its styles**, in a `.module.css` beside it. A page has
  no stylesheet.
- **No reaching in.** A stylesheet never selects another component's
  elements, by class, data attribute or tag. To make a component look
  different in a context, give it a prop or a variant (`Button`'s `light`,
  `Section`'s `tone`). Where a container sizes or spaces its children, the
  child reads a custom property the container sets on itself:
  `--container-width`, `--button-padding` / `--button-font-size` /
  `--button-font-weight` (`Button`), `--icon-button-size` (`IconButton`). A
  `className` passed in is for the component's place in a layout (margins,
  position), never a property it sets itself. Two modules never set the
  same property on the same element: which wins would depend on which
  stylesheet loaded last, and Next doesn't promise an order.
- **`.container` sets only its sides** (its width, side margins and side
  padding), so a module class on the same element can set its top and
  bottom.
- **Every colour is a token.** No hex, `rgb()`/`hsl()` with numbers, or
  named colour outside `styles/tokens.css`; Stylelint refuses them. An alpha
  uses the `-rgb` channels: `rgb(var(--white-rgb) / 0.1)`.
- **In `components/ui/`, sizes are tokens too**: margins, padding, gaps,
  font sizes and corners are `--space-*`, `--text-*`, `--radius-*` or the
  density's tokens, and Stylelint refuses a raw `px` or `rem` there
  (`docs/style-guide.md`, "Using the spacing", "When a value isn't a
  token"). The kit's files not converted yet are listed in
  `stylelint.config.mjs`, to be converted, not added to.
- **Density is a container's.** A screen of tables and filters (the staff
  interface, through `StaffPage`) sets `data-density="compact"` on itself,
  and the kit's pieces inside it are tighter. Components take no density
  prop (`docs/style-guide.md`, "Density").
- **Fields are the kit's.** Every `<input>`, `<select>` and `<textarea>` is
  one of those in `components/ui/Controls.tsx`, labelled with `Field.tsx`'s
  pieces and laid out with `Form.tsx`'s (`tests/checks/form-controls.test.ts`).
- **Class names in a module are short and local** (`.hero`, `.title`), one
  class deep where the markup allows. State a script or a test reads is an
  attribute (`data-active`, `aria-pressed`, `aria-expanded`), not a class.
- **Classes from content.** HTML that `lib/` writes as strings (press
  logos, blog footnotes) keeps global class names, which the component
  showing it selects with `:global()` inside its own root class. So search
  the whole repo, not only `app/` and `components/`, before deleting a
  class as unused.

## Parts with rules of their own

Two parts of the public site are built to a design of their own, the
weekly briefings and the marches' pages. Each follows every rule above
except where its section says otherwise.

### The weekly briefings

`/campaigns/briefings` follows its designer's A4 layout, which comes as an
HTML page each week (`docs/style-guide.md`, "Parts with a look of their own").
Its particulars:

- **A briefing is data and its kit.** Each briefing's file,
  `lib/content/pauseai-uk/briefings/<slug>.tsx`, gives its week and key stories as
  data; its summary is the key stories' headlines (`defineBriefing` in
  `define.tsx`). The file writes the rest with the pieces in
  `components/briefings/`: `BriefingBox`, `BriefingColumns`,
  `BriefingQuote`, `BriefingText`'s pieces, the charts, `BriefingSources`.
  A new week's briefing is the design's HTML rewritten with those pieces
  in a new file, listed first in the folder's `index.ts` ("Adding a week's
  briefing", below). A new chart is a
  new component in `components/briefings/`.
- **Colours by topic.** The `--briefing-*` tokens are the design's palette,
  one a topic. A box sets `--tone` on itself (`toneStyle` in `tone.ts`),
  and what's in it draws in that colour: list markers, quote rules,
  headings' accents and charts.
- **Plain elements styled by the sheet.** `BriefingSheet` styles the
  paragraphs, lists, headings and source marks a briefing is written in,
  inside `:where()`, so any piece's own class outranks them. A box spaces
  what's in it with its `gap`.

#### Adding a week's briefing

The designer sends the week's briefing as one HTML page. Each week's is
written the same way, so the briefings stay alike:

1. **A branch of its own**, `briefing-<13th>-<20th>-<november>`, from
   `npm run worktree`.
2. **A file named for the week**:
   `lib/content/pauseai-uk/briefings/ai-news-weekly-briefing-13th-20th-november.tsx`,
   with that as its `slug`. Its `title` is "AI News Weekly Briefing -
   13th-20th November", with hyphens, whatever the HTML's `<h1>` has; its
   `date` is the week's last day, the Friday; its `author` is the byline's
   name. List it first in `index.ts`.
3. **Its week** is the masthead's calendar: Monday to Friday, each day's
   events, `what` as the calendar words it, `tone` by its dot's colour
   below. The calendar rings each day with something on, whichever days
   the design rings.
4. **Its key stories**: each bold lead is a `lead`, the words after it its
   `body`.
5. **The rest, piece by piece.** Each `<section class="box ...">` is a
   `BriefingBox`, its tab's words the `title`, its class the `tone`. Inside
   it, what the design's classes become:

   | The design's                          | The kit's                                                                              |
   | ------------------------------------- | -------------------------------------------------------------------------------------- |
   | `h3` with `<span class="accent">`     | `h3` with `<Accent>`                                                                   |
   | `.lab`                                | `<Subhead>`                                                                            |
   | `blockquote.q`, `.who` under it       | `<BriefingQuote who="…">`, `size="small"` when two are side by side                    |
   | `.grid2`                              | `<BriefingColumns layout="even">`                                                      |
   | `.split`, text and a quote            | `<BriefingColumns layout="aside">`                                                     |
   | `.split`, text and a drawing          | `<BriefingColumns layout="figure">`                                                    |
   | `.bottom`, two boxes in a row         | `<BriefingColumns layout="pair">`                                                      |
   | `<figure>` across the box             | `<BriefingFigure>`                                                                     |
   | `<figure>` in a column beside text    | `<BriefingFigure beside>`                                                              |
   | `.flags` after a heading              | `<BriefingFlags>` under the heading                                                    |
   | `.cols2`                              | `<ColumnList>`                                                                         |
   | `ul.sub`                              | a `ul` inside the `li`                                                                 |
   | a dashed frame round a story          | `<BriefingInset>`                                                                      |
   | a last line under a dashed rule       | `<Aside>`                                                                              |
   | `.item`'s dashed rule between stories | nothing: the next `h3` starts the story                                                |
   | `.nextcal`                            | `<WeekCalendar>` above the list of dates                                               |
   | `<sup class="c"><a href="#s4">`       | `{cite(4)}`, `{cite(1, 7)}` for two                                                    |
   | `.sources li id="s4"`                 | `<li id="source-4">` in `<BriefingSources>`, `<i>` as `<em>`, links `rel="noreferrer"` |

   The tones by colour: blue `#1f6aa5` parliament, purple `#7b4f9d`
   industry, teal `#0b8a84` international, red `#b3261e` risk, green
   `#5b9a3c` good, grey `#4b4b48` diary.

   The words are the author's final copy, not placeholders, copied exactly, but
   straight quotes and apostrophes made curly (“ ” ‘ ’). A link to the
   march is `MARCH_PATH` (`lib/content/pauseai-uk/redirect-addresses.ts`).

6. **Its pictures**: `node scripts/briefing-images.mjs <file.html>` lists
   the drawings; name them, in that order, with `--figures`, and give the
   flags' two-letter codes with `--flags`. It writes each drawing as a PNG
   in `public/pauseai-uk/images/briefings/`, in the design's font, and prints the
   width and height for its `BriefingFigure`, and adds any flag missing
   from `flags/`. A figure's `alt` says what the drawing says.
7. **Something the kit lacks** is a new piece, or a variant of one, in
   `components/briefings/`, with its example in the gallery
   (`app/(sites)/pauseai-uk/(tools)/gallery/_examples/briefings.tsx`), a test in
   `briefings.browser.test.tsx`, and a frame in a flow of
   `tests/storyboard/briefings.spec.ts`, whose line in `docs/testing.md`
   says it. Look at it in the gallery first: it may be there already.
8. **Check it.** `lib/content/pauseai-uk/briefings/index.test.tsx` checks every
   briefing cites only the sources it lists, numbered in order. Then the
   gate, and a look at the briefing's frames on both viewports beside the
   design's HTML.

### The march sign-up

The marches' pages (`app/(sites)/pauseai-uk/(march)/demonstrations/`) are a
sub-site in the site's style, with a few looks of its own
(`docs/style-guide.md`, "Parts with a look of their own"). The sections both
sites' marches use are in `app/(sites)/_components/`, above the two groups
of pages that share the look. PauseAI UK's pages are in
`pauseai-uk/(march)/`, whose layout is the site's header and footer
around the sub-site's frame. The March for an AI Treaty's are in
`ai-treaty-now/` (below).

A shared section has no organisation's words or pictures of its own: the
page that draws it hands them in. The form is one: each march hands it its
words (`MarchFormCopy`) and what it asks (`MarchFormAsks` in
`lib/march-registration.ts`), such as whether it has to have a postal
code, and the route that takes it checks it by the same. PauseAI UK's are in `march-words.tsx`,
in `pauseai-uk/(march)/_components/`, beside the sections only its
marches have: the share card and the cards' flow, the turnouts, and a past
march's hero and end. AI Treaty Now's are in
`lib/content/ai-treaty-now/march.tsx`. Oxlint refuses an import of an
organisation's content in the shared folder, its types aside
(`ORGANISATION_CONTENT` in `oxlint.config.mts`, tried in
`tests/checks/shared-sections.test.ts`).

Each march has a page, named for its month. The next march's is the
sign-up. A past march's is a record of it: the same sections with how
many registered in the end, and without the day's details or the form.
Each march's facts are in `lib/content/pauseai-uk/march.ts`, where `march` is the
next one, which `/march` leads to. The sub-site's exceptions to the rules
above:

- **One stylesheet for the sub-site.** Its components share
  `march.module.css`, beside them, written in the order its rules cascade,
  and take their classes through `m()` (`_components/classes.ts`). Its
  element styles sit inside `:where(.frame)`, and every page of the
  sub-site is in that frame (`MarchSignupFrame`), so they reach nothing
  outside it. Its orange is `--march-orange` in `styles/tokens.css`; the
  rest are the site's tokens.
- **Its own fields.** The march's form's controls are its own, drawn to
  match the site's, not the kit's (`tests/checks/form-controls.test.ts`).
- **PauseCon's pages are in it.** PauseCon UK 2027's page and its
  sign-up form (`app/(sites)/pauseai-uk/(march)/pausecon-uk-2027/`) share the frame, the
  bands, the type, the orange button and the hero. What only they have is
  in a stylesheet of their own beside their components, and the form's
  fields are the kit's.
- **A skip link.** PauseAI UK's layout renders the site's `<Nav>` and
  `<Footer>`, with a skip link before the header.
- **The March for an AI Treaty.** AI Treaty Now's site, for a march in San
  Francisco, is served at its own address (`proxy.ts`,
  `lib/site-hosts.ts`) from its own folder (`app/(sites)/ai-treaty-now/`).
  Its layout has its own bar across the top, the frame and a skip link,
  and none of the site's header or footer. Its page is mostly the marches'
  sections, given its words through their props
  (`lib/content/ai-treaty-now/march.tsx`), with a hero and a few pieces of its
  own in the folder's `_components/`. Its stylesheet, `treaty.module.css`
  there, turns the orange and the accent to its red and the buttons to its
  blue (`--treaty-red` and `--treaty-blue` in `styles/tokens.css`). Its
  form is the marches' (`SignupForm`), asking what `treatyFormAsks` says,
  and is sent to a route beside its page, `/register`
  (`app/(sites)/ai-treaty-now/register/`), which
  keeps the sign-up as one of AI Treaty Now's form entries
  (`docs/domain-concepts.md`, "Form entries").
- **Marker pen.** `Marker` draws a hand-drawn underline, circle or
  highlight in the orange with rough-notation. An underline is there from
  the start; a circle or highlight draws in once its words are a third of
  the way up the window.

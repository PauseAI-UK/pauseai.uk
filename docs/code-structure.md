# Code structure

How the code is laid out, where new code goes, and the rules that keep it
that way. Testing is in `docs/testing.md`, the look in
`docs/style-guide.md`, and what the features do in
`docs/domain-concepts.md`.

## The parts

The repo is one Next.js app with two faces, each a route group in `app/`:

- **The public sites**, `app/(sites)/`, one folder for each organisation,
  named by its slug ("Organisations", below). PauseAI UK's is in three
  groups, each with a layout of its own. `(site)/` is the public site,
  `(march)/` is the marches' pages and PauseCon's ("The march sign-up",
  below), and `(tools)/` is the volunteer tools, the trackers and the
  component gallery. What two sites' pages share is in
  `app/(sites)/_components/`.
- **The staff interface**, `app/(staff)/staff/`, behind Google login, made
  of features ("Feature folders", below). Every organisation that has
  staff pages shares it.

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

This is Next's "split" strategy
(https://nextjs.org/docs/app/getting-started/project-structure): shared
code at the root, code one route uses beside that route. Route groups such
as `(sites)` don't appear in URLs, and Next never makes a folder starting
with `_` a route.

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
| `keys`        | Each organisation's keys to outside services: its Keys page, and whether each key works                                                                                           |

Beside the features, `_components/` has `ui/`, the staff kit, and
`shell/`, the frame every staff page sits in. `_components/email/` has the
blocked addresses' parts that need no other feature, and the connected
Gmail's.

### Which feature uses which

`FEATURES` in `oxlint.config.mts` lists each feature with the features it
may use. Every feature but `email` uses `accounts` (for `requireStaff()`
and `Permission`), and most use `email`. Leaving those two out, each row
uses only rows below it, but for `events`, which is listed with `keys`:

```
keys          jobs
jobs          every feature whose work a job does
oversight     asks, supporters, politicians, letters, broadcasts
broadcasts    asks, supporters, politicians, letters, mailings, campaigns
conferences   events, supporters, mailings
events        supporters, keys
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
  anyone sends through `email`, so `email` can use none of them. What a
  bounce of a feature's email does (mark a letter, opt a supporter out) is
  handed in as the feature's hooks (`DeliveryHooks`), which
  `lib/oversight/delivery-problems.server.ts`, above them all, puts
  together.
- **The connected Gmail accounts are the sending layer's**, as sending is
  built on their access, though each is kept on a staff account's row. The
  Gmail card on your own page is the sending layer's too, and the page,
  which is accounts', hands it the action that disconnects it.
- **The audit log and the import log are below every feature**, in
  `lib/server/`. Every feature writes to them, so if they were in
  `oversight` or `jobs`, every feature that logs would have to use those
  two, which are at the top. Reading the logs back for their pages is
  oversight's and jobs'.
- **Asks stand alone.** An ask needs nothing of politicians, while a
  politician's record, list and page all show answers to asks.
- **The code's campaigns are content**
  (`lib/content/pauseai-uk/email-your-mp.ts`), below every feature, as
  letters send a campaign's attachments. What each kind of campaign is
  (`CAMPAIGN_KINDS` in `lib/campaign-kinds.ts`) is below every feature
  too, as supporters' and the dashboard's queries ask it. The rest of the
  Email your MP form's logic is campaigns'.
- **Campaigns are above mailings.** A campaign's letter is a mailing's
  letter, written in the mailings' editor, so campaigns use mailings,
  never the other way.
- **Letters is below politicians and mailings**, which both send letters
  and show them. Where a letter's page shows something of a higher
  feature, the page hands it in, as `LetterThread` takes `showLetter`.
- **Erasure is its own feature.** It erases from every table, so it uses
  supporters and letters. If it were in supporters, supporters and letters
  would use each other.
- **Notes are their own feature.** Supporters' and politicians' pages both
  show them, and they need only accounts.
- **The dashboard's tiles load their own numbers**, so each group of tiles
  reaches only what it counts.
- **`lib/server/` is infrastructure only**: what any code stands on,
  whatever the feature. A feature's server code is in its own folder. A
  binding fetches, and gives back what its service answered. The feature
  that asked knows the service's paths and reads the answer. ControlAI's
  two pages are the exception, read beside their binding, as several
  features read them.
- **`CampaignName` is at the top of `_components/`.** Several features'
  pages show a campaign's link, and if it were in campaigns, politicians
  would use campaigns, which use politicians.
- **The public site may use a feature's logic**, as Email your MP finds an
  MP with politicians' and sends with letters'. Nothing in `lib/` imports
  `components/` or the public routes back.

Where a lower module needs something of a higher one, move it down or have
the higher one pass it in, as above. The words follow the same order
("Where the words go", below).

### What every feature stands on

At the top of `_components/`, of `lib/` and of `lib/server/` is only what
stays outside the features, such as how a staff list and a form are made,
the audit and import logs, and small helpers. `STAYS` in
`tests/checks/staff-components.test.ts` lists each file, with why. The
check fails on a file not on the list, so a new file goes in its feature's
folder, or on the list with its reason.

None of it uses a feature's code, so a change to a feature reaches only
that feature and those above it. It may import a feature's types, which
cost nothing at run time, and nothing else of it (`belowFeaturesLayer` in
`oxlint.config.mts`). What needs to know every feature sits above them
all, in `app/`, as the lists with saved filters do
(`app/(staff)/staff/saved-lists.ts`). Where one of these files needs
something of a feature, the feature hands it in, or the code moves into
the feature, as a form whose reading needs a feature's values is read
there (`lib/asks/forms.ts`).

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
`lib/accounts/session.ts`, not `staff-session.ts`. Keep a word where
dropping it would leave the name unclear (`letters-inbox.server.ts`).
Where a pure module and a server one would share a name, the server one
keeps it and the pure one is named for what it holds
(`lib/supporters/records.server.ts` and `lib/supporters/supporters.ts`).
Components keep their names.

**Imports** use the `@/` alias for anything outside the current folder.
Inside `app/`, a route reaches the `_components/` folders above it by a
relative path, never by `@/app/`, and a staff feature's components reach
another feature's by `../<feature>/`.

## Where the words go

Words are kept apart from the code, in copy objects, so they can be changed
in one file, and components and tests refer to them by name
(`jobsCopy.runs.replaced`), so changing them breaks nothing. A page's own
text may be written in the page.

- **A staff feature's words** are in one object named for it
  (`accountsCopy`), in up to two files. `lib/<feature>/copy.ts` has those
  its logic or server code reads (emails, problems, words a component
  shares with `lib/`). `_components/<feature>/copy.ts` has those only its
  components use, and spreads the first, so a component imports only its
  own folder's `copy.ts`.
- **Words several features share** are `staffVocabulary`
  (`lib/staff-vocabulary.ts`): the kit's, and the few of the domain's that
  features which can't use one another both read. A feature's words that
  others read are in its own copy, which they import. The staff frame's
  page names are `shellCopy` (`_components/shell/copy.ts`).
- **Words below every feature** are with the code below every feature: the
  import log's (`lib/import-runs-copy.ts`), the server's routes' problems
  (`lib/server/copy.ts`), and each outside service's beside its binding
  (`luma-copy.ts` in `lib/server/outside-services/`).
- **The organisation's name and address** are never written into the staff
  pages' words, as the pages are every organisation's. A sentence that
  names it is a function of its name, its address or its staff domains,
  which the caller takes from the organisation
  (`lib/organisation-names.ts`). `tests/checks/organisation-names.test.ts`
  fails on "PauseAI UK" or "pauseai.uk" in a copy file or a staff
  component, but for the files it lists as PauseAI UK's own.
- **A number in words** goes through `plural()` or `count()`
  (`lib/content/plural.ts`).
- **Words not written yet** are placeholders, which `npm run placeholders`
  finds (AGENTS.md, "Never write final copy").

## Where code runs

A module's name says where it runs, wherever its folder is
(`tests/checks/runs-where.test.ts`, whose comment lists the files left
out, such as Next's own and Server Actions):

- `x.server.ts` runs only on the server, and starts `import "server-only"`.
  Next stops the build if a client component imports it, so a secret or a
  query can't end up in the browser. A module that reads `process.env`, or
  imports the database, the settings or an outside service's binding, is
  one of these.
- `x.client.ts` runs only in the browser, as it uses `window`, `document`,
  storage or a canvas when it's called, and starts `import "client-only"`.
- Anything else runs on both: pure logic, types, words, and components.
  A component has no suffix, `"use client"` or not.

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
holds it, and the rule's own comment and message say the rest.

Our own rules are ESLint's `no-restricted-syntax` and its import rules,
which Oxlint runs as the site's plugin (`oxlint-plugin.mjs`). So they're
named `site/…`, as in a comment that turns one off for a line
(`// eslint-disable-next-line site/no-restricted-syntax -- why`), and
`tests/checks/` tries them on made-up files (`tests/checks/oxlint.ts`).

### Imports

- **Which folders import which** (`LAYERS` in `oxlint.config.mts`). A
  route imports `components/`, `lib/` and the `_components/` folders above
  it, never another route's. `components/` imports no route, and `lib/`
  neither routes nor components, but for `lib/content/`, which is partly
  JSX. Nothing in the site's code imports `tests/`, as what a fixture
  build needs is in `lib/server/fixtures/`. Tests, the gallery and the
  examples beside components may reach across.
- **A staff feature imports only the features it's listed with**
  (`FEATURES` in `oxlint.config.mts`, "Which feature uses which", above),
  and what every feature stands on.
- **What every feature stands on imports no feature's code**, only its
  types (`belowFeaturesLayer` in `oxlint.config.mts`; "What every feature
  stands on", above). `tests/checks/feature-imports.test.ts` tests both
  rules.
- **Only feature folders**: a file at the top of `_components/`, `lib/` or
  `lib/server/` is on `STAYS` (`tests/checks/staff-components.test.ts`).
- **No import cycles**: no module imports itself, however far round, type
  imports aside (`tests/checks/import-cycles.test.ts`).

### Pages

- **Pages are thin.** A `page.tsx` holds its metadata, its data loading
  (calling `lib/`) and the order of its sections. Markup is in components,
  and logic in `lib/`, where they can be tested. Pages and layouts are
  outside the coverage gate, so they have no branches at all
  (`tests/checks/thin-pages.test.ts`). A page that 404s on a missing
  record calls `found()` (`lib/found.ts`), one that reads a filter from
  its URL calls its list's parser, and one whose markup depends on state
  renders a component that takes it as props.
- **Redirects are the proxy's**, from each organisation's list in
  `lib/redirects.ts`, never a page that calls `redirect()`
  (`PAGE_REDIRECT` in `oxlint.config.mts`), nor `next.config.ts`, whose
  redirects would behave differently on Netlify. A redirect that depends
  on the request (who's logged in, a merged supporter's old ID) is a
  `lib/` helper the page calls first, as `requireStaff()` is. Links within
  the site never lead to one.
- **Metadata** comes from `pageMetadata()` (`lib/metadata.ts`). A page's
  `generateMetadata` reuses the page's loader, wrapped in React's `cache()`
  (https://react.dev/reference/react/cache) so it queries once a request.
  So its arguments are an ID or a slug, never an object, which `cache()`
  compares by identity (`lib/server/page-loaders.test.ts`).
- **Staff pages** each call `requireStaff(part)` first, naming the part of
  the staff site's tree they're in (`lib/staff-sections.ts`), as does every
  staff route handler and Server Action (`tests/checks/staff-auth.test.ts`).
  A button used in two parts names the part of the thing it changes.
  `proxy.ts` only checks the cookie exists. A page that shows more to
  staff who can open another part asks `canOpen()`.
- **A staff list is defined once**, in its feature's
  `lib/<feature>/list-search.ts`, with `defineStaffList`
  (`lib/staff-lists.ts`), which its URL's reading, its sort, its headings
  and what a saved filter keeps all come from. Each parameter that chooses
  what it shows says once what it can be: words typed, a list, the
  organisation's own list, or those its feature loads. Its filter bar, its
  parser and the check of a kept filter
  (`lib/<feature>/filter-problems.server.ts`) read that. A list with saved filters
  is one of `SAVED` (`app/(staff)/staff/saved-lists.ts`).
  `tests/checks/staff-lists.test.ts` fails on a list whose path isn't in a
  part of the staff site.
- **Notifications' strips are the frame's.** A staff page shows the
  notifications waiting on it only through `Page`, which it gives the
  kinds it names with `stripsOnPage()`, or on a record's page
  `stripsOnRecord()` (`lib/email/notify.server.ts`). Leaving out a kind
  whose strips show on the page is a type error. Nothing else loads or
  draws a strip (`tests/checks/notification-strips.test.ts`), so what a
  notification covers is always said in its kind's words.
- **Layouts own the chrome.** Pages don't render `<Nav>`. Their route
  group's layout does, through `SiteFrame`
  (`tests/checks/site-frame.test.ts`).

### Components

- **Components render their state**, from React state or props, never by an
  effect that finds elements and edits them, which React can render over.
  Use a ref only for an element an effect measures or observes. Oxlint
  fails on the DOM calls in `app/` and `components/`. The few files that
  still edit the page directly are `UNCONVERTED_DOM_EDITS` in
  `oxlint.config.mts`, to be converted, not added to.
- **No scripts in `public/`.** Browser behaviour is a typed `"use client"`
  component.
- **A path to a file in `public/` leads to one.** Nothing in the build
  fails when a picture or PDF the code links to isn't there, so
  `tests/checks/public-assets.test.ts` checks each path the code names.
- **Write it once.** Pages that share a shape share a component, as each
  group's page is `GroupPage`, with its content in
  `lib/content/pauseai-uk/group-pages.ts`.
- **Browsers.** The site is built for browsers up to about a year old. In
  older ones it may look a bit off, but every page must stay readable and
  every link and form usable. Use a new feature without asking, and flag
  one that would break an older browser.

### Errors

- **A caught error is rethrown or reported** with `problem()`
  (`lib/server/problems.server.ts`), as one of its feature's declared
  problems, with the error. Every way out of a catch reports first. A
  Server Action that catches an error so that its page carries on keeps it
  with `keepCaught()` (`lib/oversight/errors-seen.server.ts`). A thrown
  error needs no catch to be noticed (`docs/domain-concepts.md`,
  "Errors"). `tests/checks/caught-errors.test.ts` holds this, and lists
  the files with a `catch` of their own. A new one uses `orFallback()` or
  `sendWithCare()`, both below, or lets the error be thrown, or its file
  joins the list with why.
  - **A feature declares its problems** in its copy file, with
    `defineProblems()` (`lib/problems.ts`), and `problem()` takes nothing
    else. A problem is known by its code (`letters.copyNotSentYet`), so
    rewording its sentence changes nothing, and renaming it or its feature
    makes it a new one (`tests/checks/declared-problems.test.ts`).
  - **A problem's values are IDs, counts and fixed codes**, never a
    private person's name or address, so nothing kept with a problem
    names anyone, and erasing a person leaves nothing behind in one. The
    types refuse plain text. Text that's public, such as a politician's
    name, goes through `publicText()`, an outside service's ID through
    `outsideId()`, and the staff mailbox a problem is about through
    `staffAccount()`. What a service said of something, which may quote
    anything, is handed to `problem()` as the error.
  - **A problem is red or amber** on the run that reports it. Red means
    the job isn't doing its work, as when Gmail refuses an inbox. Amber
    means it did its work and left something for staff to tidy, as a
    contact's badly formatted phone number. A feature names its amber
    ones where it declares them (`amber`), and the rest are red. A run
    with a red problem says "Not working" on its job's page, and counts
    towards the health check going bad (`docs/operations.md`, "The health
    checks"). One whose problems are all amber says "Problems", and
    doesn't.
  - **Sending something a run has taken** goes through `sendWithCare()`
    (`lib/email/send-with-care.server.ts`), so one that went but couldn't
    be marked sent, or whose send broke off with no answer, is never sent
    twice. A letter of any kind goes through `sendLetterVia()`
    (`lib/letters/lifecycle.server.ts`), built on it.
  - **A send that didn't go says what it came to**, one of a fixed set
    (`UnsentEmail` in `lib/email/email.server.ts`; `UnsentMessage` in
    `lib/letters/channels.server.ts` adds a text's own): `blocked`,
    `refused` for the message's own sake, `later` for the account's or the
    provider's, or `may-have-gone`. Whatever reads a send's result says
    what it does about each, in a `switch` with no `default`. Only `later`
    is ever tried again by itself.
  - **Nothing in the site's code uses `console`**, which reaches only
    Netlify's logs (`CONSOLE_RULE` in `oxlint.config.mts`). What isn't a
    failure is written there with `note()`, beside `problem()`.
  - **An error's words** are written with `describeError()`, never
    `String(error)`, which drops its cause
    (`tests/checks/problem-reporting.test.ts`). An error kept in a column
    is kept with `keptError()`, with what kind of failure it was, so what
    reads the column never reads the words to tell a rate limit from an
    outage (`DESCRIBE_ERROR_IMPORT` in `oxlint.config.mts`).
- **Every layout has an error page beside it**, an `error.tsx`, so a page
  that throws, or whose Server Action does, keeps the header and footer,
  or the staff navigation (`tests/checks/error-pages.test.ts`).
- **A save from an event goes through `useSave`** (`components/ui/`): a
  box that saves as it's ticked, a button that sends, anything that calls
  the server outside a form's own action. Without it the failure replaces
  the page, or shows nothing (`SAVE_RULES` in `oxlint.config.mts`). A
  choice that saves as it's made, a tick box or a switch, shows the choice
  at once and goes back if its save fails (`useSavedChoice`, beside
  `useSave`). Something typed and then sent, a note or a reply, keeps what
  was typed and stays open, saying it wasn't sent.
- **A form's server code answers one shape** (`lib/form-result.ts`),
  whether it's a route or a Server Action: `{ ok: true, … }` with what the
  form needs next, or `{ ok: false, reason }`. The reason is a code, one
  of a fixed set, never a sentence, which the types hold. The component
  that shows the form says it in words from its own feature's copy, so no
  wording is chosen in the server's code.
  - A route answers a refusal as 200, as it's an answer. Any other status
    is the server having gone wrong.
  - **The browser asks the site's own routes through `lib/ask-server.ts`**,
    which throws on an answer that isn't ok, so no form takes a failure
    for an answer (`FETCH_RULE` in `oxlint.config.mts`).
- **A staff Server Action answers that shape or redirects**, and says
  which where it's declared, as a visitors' form's does (`ACTION_RULE` in
  `oxlint.config.mts`). Input it can't use is one of three things, each
  handled its own way:
  - **A field the form fills in itself is missing or malformed**, such as
    a record's `id` that isn't a number. Staff can't cause that by typing,
    so it's a bug in the form or a request made up. The action throws,
    after `requireStaff()`, and it's kept as an error. The readers in
    `lib/staff-forms.ts` throw for these, so an action can't forget to
    check.
  - **Staff typed something the form can't take**, such as a name that's
    only spaces. The action answers a reason, such as `"blank"`, and the
    form says so under the field.
  - **The thing has gone since the page loaded**, such as a filter someone
    else deleted. The action answers `"gone"`, having refreshed the page,
    and the page says so at its top. Deleting what's already gone is done,
    and says nothing.

  A visitors' form never throws on bad input, as bots post anything, and a
  refusal there is the form working. A staff action refreshes pages with
  `refreshStaff()`, never `revalidatePath()` itself, so the sidebar's
  counts are refreshed too (`tests/checks/staff-refresh.test.ts`).

- **A staff form that sends a Server Action is a `ResultForm`**
  (`app/(staff)/staff/_components/ui/ResultForm.tsx`), never a plain
  `<form action>` (`STAFF_FORM_RULES` in `oxlint.config.mts`). It says a
  refusal where its `<Refusal />` is, under the field it's about or under
  the button of a form with no field, in the feature's words for each
  reason. A text field of one that isn't held in state is a
  `RefusedTextInput` or `RefusedTextArea`, as React empties a form's
  fields once its action ends. That the thing has gone is said at the top
  of the page instead (`atTop`), as the page catching up often takes the
  form away.
- **An outside service fails in one way, as an `OutsideFailure`**
  (`lib/server/outside-services/outside-failure.server.ts`). Whatever a
  binding throws is one, with the same fields whichever service it was
  (`OUTSIDE_THROW_RULE` in `oxlint.config.mts`).
  - A caller asks the kind (`error.kind === "rate-limited"`), or a field
    the binding set, and never reads an error's words to decide what to
    do (`tests/checks/error-text.test.ts`). The binding works out the
    kind, from the status and the service's own code. Where a service says
    something only in its message, such as the addresses Postmark names as
    inactive, its binding reads the message and sets a field. Whose fault
    a failure to send an email is, the account's or the email's own, is
    such a field too (`sendFault` on `GmailError` and `PostmarkError`).
  - **A binding never takes a refusal for an empty answer.** Its `ask()`
    (`OutsideBinding`, below) throws for an answer that isn't ok, unless
    the caller names the statuses it takes as answers, as a 404 for
    something that isn't there, so a refusal is reported as the service
    failing. Its `json()` fails as the service's for a body that isn't
    JSON, as a page of HTML served with a 200 is. Oxlint refuses `if
(!res.ok) return` in a binding (`NOT_OK_RULES` in `oxlint.config.mts`).
  - **Code that carries on without a service** uses `orFallback()`
    (`lib/server/outside-services/fallback.server.ts`), which reports the
    failure as a problem and gives a fallback. It catches only an
    `OutsideFailure`. Anything else thrown is a bug of ours, and is thrown
    on to the Errors page, never reported as the service being down.
- **Oxlint holds the rest**, with the types (`TYPED_RULES` and
  `TYPED_SITE_RULES` in `oxlint.config.mts`). It fails on a promise nobody
  waits for, which says so with `void` if it's meant to run on its own, on
  a throw of what isn't an `Error`, and on a `switch` that leaves out one
  of a set of codes. A promise used where its value was meant, as in
  `Boolean(promise)`, the type check refuses (`scripts/typecheck.mjs`).

### Server code

- **Outside services** (Luma, Postmark, Gmail, WhatsApp, CiviCRM, Stripe
  and the rest) are each called from one binding in
  `lib/server/outside-services/`, an `OutsideBinding`
  (`outside-binding.server.ts` there), so tests and fixture builds can
  answer instead (`docs/testing.md`, "Mocking"). Each binding says which
  service it is, the hosts it asks, its fake (`lib/server/fixtures/fakes/`),
  which answers in its place, so a change to one fake reaches only the
  flows that call that service, and where its key is: the organisation's,
  a setting of the environment's, handed in by the caller, or none. It
  reads its key with `key()`, which throws `notSet()` for one that isn't
  set, and asks with `ask()`, through `outsideFetch`, which nothing else
  imports. Oxlint fails on `fetch()` in server code, on a network module,
  HTTP client or SDK, and on a service's API host outside its binding
  (`SERVICES` in `oxlint.config.mts`, where a new binding's host goes).
  `tests/checks/outside-bindings.test.ts` compares the bindings with
  `OUTSIDE_SERVICES`, the fakes and `SERVICES`.
- **Email** goes out only through `sendWith()`
  (`lib/email/email.server.ts`), which skips blocked addresses and records
  each send (`docs/domain-concepts.md`, "Email"). The site's code calls it
  as `send()` (`lib/email/sending.server.ts`). Oxlint lets nothing else
  import Postmark's and Gmail's sending.
- **Reading email** is all in `lib/email-parsing/`. A message is read from
  its HTML when it has any, as that's what its writer and reader saw.
- **Never jsdom.** Netlify runs the server on AWS Lambda, whose Node
  refuses `require()` of an ES module
  ([AWS's docs](https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html#nodejs-experimental-features)).
  A package Next keeps out of the server's bundle (`serverExternalPackages`
  in `next.config.ts`, and Next's own list) that does so fails on Netlify,
  though it loads on any other Node. jsdom is one. To parse HTML into a
  document, use linkedom, which is bundled (`lib/press/page.ts`), and to
  read HTML as text, `htmlparser2`. Oxlint fails on importing jsdom, and
  `tests/checks/lambda-require.test.ts` loads each of our packages that
  Next leaves out of the bundle with Lambda's flag on.
- **The database** is reached only through `lib/server/db.server.ts`
  (Oxlint). Queries are plain SQL. One built from parts, such as a list's
  filters, uses the `sql` tagged template (`lib/server/sql.server.ts`),
  where each `${value}` is a parameter. Never count `$n` by hand. Tables
  follow "SQL", below.
- **Migrations** are new files in `netlify/database/migrations/`, which
  Netlify applies before each publish. Each is backward compatible (expand,
  then contract), works with or without a transaction, and is never
  edited once pushed (AGENTS.md, "Migrations are fixed once pushed";
  `docs/development.md`, "Adding a migration"). A change to what tables
  hold or how they relate is planned first (AGENTS.md, "A new data
  structure gets a plan first").
- **A letter's status** changes only through `transition()`
  (`lib/letters/lifecycle.server.ts`), one statement, so two runs can't
  both take a letter. Every letter is sent by `sendLetterVia()` with its
  send (`SendMessage` in `lib/letters/channels.server.ts`).
- **Who sends a mailing or a broadcast is its provider** (Postmark, Gmail
  or WhatsApp), which its row says (`mailings.provider`). What each is, its
  channel, its receipts and its words, is `PROVIDERS` (`lib/providers.ts`),
  and what each does, its limit, its pace, its send, lifting its block and
  what its refusal of a copy does, is `COPY_PROVIDERS`
  (`lib/broadcasts/providers.server.ts`). No other code compares a provider
  or a mailing's channel by name (`tests/checks/providers.test.ts`): it asks
  the entry, or picks by channel with `byChannel()` or `byProvider()`.
- **Settings** come from `config` (`lib/server/config.server.ts`). Nothing
  else reads `process.env` (`PROCESS_ENV_RULE` in `oxlint.config.mts`),
  but the few files the config allows it.
- **Links to the site** in emails and redirects are built with
  `siteUrl(path, request)` (`lib/site-url.server.ts`) on the deploy's own
  address, never from a request's URL or Host, which on Netlify are
  another host or anyone's to set (Oxlint). The link is at the address of
  the organisation the work is for. Links in pages are relative.
- **Scheduled jobs** all run in one Netlify background function,
  `netlify/functions/run-job-background/`, which POSTs to `/api/cron/<job>`
  with `CRON_SECRET`, and again while the job has more to do, for up to 12
  minutes (`netlify/scheduled.ts`). Each job's scheduled function, in its
  folder in `netlify/functions/`, only starts it, and so does the job's
  button on its page. The work stays in the app, where
  `lib/jobs/jobs.server.ts` says what runs each job, and runs it as a run
  of the import log, whatever the job does
  (`tests/checks/cron-runs.test.ts`).
  - **The function is started at, and calls back to, the address that
    serves the jobs' routes**, never an organisation's own, which may not
    (`apiAddressIfKnown()` in `lib/site-url.server.ts`): whoever starts it
    says where in the start (`JobStart`'s `site`), and the organisation
    the run is for travels as its `org`.
  - **A job declares what it is in `JOBS`** (`lib/import-runs.ts`), every
    field required, and its result's type under the same name in
    `JobResults` (`lib/import-run-types.ts`). No code compares a job with
    a name written out (`tests/checks/job-names.test.ts`): it reads a
    field of the declaration, or a table with an entry for every job
    (`docs/domain-concepts.md`, "Imports", lists what a new job needs).
- **A webhook's route is a spec handed to `webhookRoute()`**
  (`lib/server/webhook-route.server.ts`), never a handler written out. The
  spec says every part, with `null` or a named choice where it has nothing
  to say: who sent the call and which organisation it's for (`verify`), the
  call's ID, how its body is read and what its events' types are, a handler
  for each type the site handles, from the route's own features, the
  problem a body that can't be read is reported as, and what the call
  answers. The shared function then answers the same way for every
  service:
  - 401 to a call that isn't the service's;
  - 400 to one without the ID its service gives each call;
  - 200 to a body it can't read, reported as that problem, as it would
    read no better sent again;
  - 200 to an event of a type with no handler, noted in the log;
  - whatever a handler throws is thrown on, so Next answers 500, the
    service sends the call again, and the error is kept under its own
    words ("Errors", above).

  A call for the organisation whose address it came to says so
  (`WHOSE_ADDRESS`), and is served only where the rest of the API is; one
  whose signer names the organisation is in `EVERY_ADDRESS`
  (`lib/site-hosts.ts`). `tests/checks/webhook-routes.test.ts` holds both,
  and fails on a route that checks an outside service's signature or
  secret outside a spec's `verify`.

- **A public form that signs someone up for Luma events is a spec handed
  to `answerSignupForm()`** (`SignupForm` in
  `lib/events/signup-form.server.ts`), as each march's and each
  conference's is. The spec says every part of it, with `null` or a named
  choice where it has nothing to say, such as how it's guarded against
  spam, its check, whether each person sends it once, its Luma events,
  how it's kept, what happens when keeping fails after Luma has them, and
  its email about "No bulk emails". The shared function owns the order of
  the steps, so no form decides its own. Another form that signs someone
  up for a march too, as PauseCon's does, hands the march's spec to
  `takeSignup()`.

### Organisations

The site serves more than one organisation, each with its own public site,
staff pages and data. The staff pages are one set of pages, which every
organisation that has any shares. What each has, and how its pages differ,
is in its entry in `lib/organisations.ts`. "Each organisation's rows",
under "SQL" below, is how its data is kept apart.

- **No code asks which organisation it is.** It reads a setting of the
  organisation's, or asks whether it has a part (`hasPart()`), so a new
  organisation needs only its entry. `tests/checks/organisations.test.ts`
  fails on code outside `lib/organisations.ts` that compares an
  organisation, its id or its name. Every category follows the same rule
  ("Kinds of a thing", below).
- **Which organisation is always handed in**, never found from a global.
  On the server it's `staff.organisation`, from `requireStaff()`, or
  `await currentOrganisation()` (`lib/server/organisation.server.ts`): the
  one whose address the request was made to, or the one a job's run or a
  webhook's call was given with `inOrganisation()`. A `"use client"`
  component asks `useOrganisation()` (`components/layout/Organisation.tsx`).
  Pure code, such as a copy file or a formatter of dates, takes the
  organisation, or the setting it needs, as an argument.
- **Its parts decide what its staff pages have.** `requireStaff(part)`
  answers 404 for a part the organisation hasn't, and a person's ticks
  open only the parts it has. Code that reads `staff_permissions` itself
  passes the ticks through `permissionsAt()` first.
- **Its jobs are listed in its entry** (`jobs`), one by one, as a job reads
  an outside service with the organisation's own account there, which
  having a part of the staff pages doesn't say.
- **Its look on the staff pages is its accent and its logo**
  (`styles/tokens.css`, and `staffTitle` in its entry). The staff pages'
  design is otherwise the same for every organisation. A picture every
  organisation's staff pages show is in `public/shared/images/`.
- **Its public site is in folders named by its slug**: its pages in
  `app/(sites)/<slug>/`, its content in `lib/content/<slug>/` and its
  files in `public/<slug>/` (`tests/checks/site-folders.test.ts`). What
  two sites share is beside the folders: the marches' sections in
  `app/(sites)/_components/`, which read no organisation's content ("The
  march sign-up", below), and the words of components any site or the
  staff pages use, at the top of `lib/content/`.
- **Its address.** `proxy.ts` answers a request to an organisation's
  address from that organisation's folder, so `pauseai.uk/donate` is
  `app/(sites)/pauseai-uk/(site)/donate/`. The API's routes that are no
  one site's, the webhooks, the health checks and the browser's reports,
  are at every address (`EVERY_ADDRESS` in `lib/site-hosts.ts`), and the
  rest at PauseAI UK's. An address that is no organisation's, such as a
  deploy preview's or a local server's, serves PauseAI UK's pages at the
  top, each other organisation's under its folder (`/ai-treaty-now`), and
  PauseAI UK's staff pages.
- **A build on fixture data** has one address, so a request says which
  organisation's address to answer it as in a header (`FIXTURE_HOST_HEADER`
  in `lib/server/fixtures/fixture-env.mjs`). No other build reads it. The
  storyboard's flows set it with `visitAs()`
  (`tests/storyboard/organisation-steps.ts`), and `npm run serve` gives each
  organisation a link of its own that adds it.
- **Its country decides how what people type is read**: a phone number
  with no country code (`lib/phone.ts`) and a postal code
  (`lib/postal-codes.ts`), and how the staff pages write each. The caller
  hands the organisation's `country` to both.
- **Its other parts show on Supporters only where it has them**: events,
  letters to MPs, an MP and broadcasts, each where the organisation has
  the part it comes from (`supporterShows()` in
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
  (`admin/keys`) and kept encrypted. Code asks for one with
  `organisationKey(service)` (`lib/server/organisation-keys.server.ts`),
  never from `config`; a binding reads it with `key()` (`OutsideBinding`,
  "Server code" above). Luma's key and webhook secret are kept this way. A
  public page that reads Luma, such as the events list or a march's count,
  names its organisation rather than reading it from the request, so it
  can still be built ahead of time, and leaves Luma out, reporting it, if
  the key isn't set or can't be read, rather than failing the build.
- **Its name is what the site calls itself to a service** that asks each
  client to say, as Wikidata, the devolved bodies and OpenStreetMap's map
  do: "AI Treaty Now (https://aitreaty.now)" (`introduction()` on
  `OutsideBinding`).
- **Its places are found by its country's place source**
  (`PLACE_SOURCES` in `lib/organisations.ts`, with a class of each in
  `lib/supporters/places.server.ts`): a UK postcode and town are looked up
  at postcodes.io, and a US ZIP code's place, and a town given with its
  state, are found in the list the postal codes job loads. No other code
  names a source (`tests/checks/place-sources.test.ts`).
- **Its events are its own calendar's.** Who owns one when nobody has
  chosen, and what its calendar's tags mean, are in its entry (`events`).
  One thing is still PauseAI UK's: `supporter_place` names its tag Big
  events, whose events don't place those who registered for them. An
  event's times are in its own zone, from Luma, which they name where it
  isn't the organisation's (`staffClock()` in `lib/staff-time.ts`).

### Naming and data

- **Names say which one.** There will be many campaigns, letters, imports
  and statuses, so an exported name for one of them names it
  (`SOBEL_BILL_CAMPAIGN`, `ControlAiImportResult`), and a generic name
  (`Signatory`, `ImportRun`) is for the one thing all of them share. No two
  exports share a name. Pass the data (an MP's statuses) rather than
  unpicking one case of it at the call site, so the next campaign doesn't
  widen the call site too. What differs between the members of a category
  is in the category's contract ("Kinds of a thing", below).
- **The parliaments are a category** ("Kinds of a thing", below), of
  houses and of bodies. Each house's entry is in
  `lib/politician-houses.ts`, each body's definition in
  `lib/politicians/bodies.ts`, and its import's own steps in
  `lib/politicians/body-imports.server.ts`.
  `tests/checks/politician-houses.test.ts` fails on a house or a body
  compared with its name, and `netlify/database/politician-houses.test.ts`
  compares what the schema says of the houses with their entries.
- **Personal data changes the privacy record.** A change that adds, copies
  or uses data about a person, or adds a processor, updates
  `docs/data-protection.md` and the privacy policy in the same change, and
  a plan for one says what it does to both, and to erasure, first.
- **A table that holds something of a supporter is in erasure's register**,
  `PERSONAL_TABLES` (`lib/erasure/personal-tables.ts`): what it holds, how
  erasing them finds their rows, and what becomes of them. Whose a row is
  comes from `theirs()` (`lib/erasure/theirs.server.ts`) and nowhere else,
  so a row under a number is found for someone linked by their email.
  `tests/checks/personal-tables.test.ts` fails on a table that's neither in
  the register nor on its list of tables that hold no one, and on a column
  or a cascade the register names that the schema hasn't.
  `lib/erasure/personal-tables.test.ts` erases someone with a row in every
  table of the register, and fails where one isn't then as its entry says.
- **Comments describe the code as it is** ("Comments", below), and nothing
  references `plans/`.

### Kinds of a thing

A category is a fixed set of kinds that the code treats each in its own
way: the countries, the providers of email and of texts, the parliaments,
the channels something is sent by, the scheduled jobs, the public forms,
the campaigns, the organisations. One member needs no contract. The rule
starts when the second arrives, and holds for every member after it. The
change that adds one writes the contract first, moves the members there
are behind it, and then adds the new one (AGENTS.md, "A second of a kind
gets a contract first").

- **A category has one module**, which names its kinds as a union and
  holds the contract every member fills in whole. Adding a member is then
  one entry or one class there, and whatever it lacks is a compile error.
- **Where each member is code, the contract is an abstract class** with
  abstract members, a subclass for each kind, and one of each in a
  `Record` keyed by the union. Each country's postal codes are one
  (`PostalCodes` in `lib/postal-codes.ts`), where a country's class has to
  say what can be one of its codes and how one is shown, its `kept()` and
  `shown()`. Where a country's places are found is another
  (`SourceOfPlaces` in `lib/supporters/places.server.ts`).
- **Where each member is data, the contract is a table** of entries of one
  type, `satisfies Record<Kind, Entry>`, or with the union taken from the
  table's keys. A table is the form too where client components or config
  need to import the facts. What differs by country is one (`COUNTRIES` in
  `lib/organisations.ts`), and so is what an email can be for (`PURPOSES`
  in `lib/email/purposes.ts`), which every list of purposes is made from,
  and how each kind of sign-up upload works (`SIGNUP_KIND` in
  `lib/supporters/signup-csv.ts`).
- **Where a kind has both** server-only behaviour and facts the browser
  reads, it has two tables keyed by the same union, one pure and one
  server-only. The kinds of notification are `NOTIFICATION_KINDS`
  (`lib/email/notification-kinds.ts`), which the sidebar reads, and
  `OPEN_KINDS` (`lib/jobs/sending.server.ts`), which has what opens each,
  by the same names, so a kind left out of it is a type error. So are the
  providers: `PROVIDERS` (`lib/providers.ts`) and `COPY_PROVIDERS`
  (`lib/broadcasts/providers.server.ts`).
- **Nothing is optional.** A contract has no `?` field, no `Partial`, no
  `as Record<string, …>` cast, no `default:` branch, and no method on the
  base class that quietly does nothing. A member with nothing to give
  writes `null`, or names its choice, so it's a decision someone made, as
  a health check that watches no part or job says `null` (`CHECK_WATCHES`
  in `lib/oversight/health.ts`). A `switch` over a kind names every member
  and has no `default:`, and Oxlint then fails on one it lacks
  (`switch-exhaustiveness-check` in `oxlint.config.mts`). A table of words
  for each kind is `satisfies Record<Kind, …>`. One that's partial by
  design, such as words for an outside service's codes with a fallback for
  the rest, is `as Partial<Record<…>>`, with the reason beside it, so its
  lookups say they may find nothing. `tests/checks/table-casts.test.ts`
  fails on a table written out and cast to a `Record`.
- **No code outside the kind's module compares a kind.** It asks the
  member, through the module, as code asks `localeOf()` of an
  organisation's country, and as no code asks which organisation it is
  ("Organisations", above). A two-way `? :` or `if`/`else` on a kind is a
  comparison, which a third member falls through.
- **The members are listed once.** Every other list of them is made from
  the module's. A list that SQL also holds, a `CHECK (… IN (…))` list or a
  literal in a view, is compared with the code's by a test, as
  `netlify/database/check-constraints.test.ts` does for the `CHECK` lists,
  `netlify/database/consent-views.test.ts` for the topics and ways the
  consent views write out, and `tests/checks/organisations.test.ts` for the
  organisations' table.
- **A new contract gets a check in the same change**, in `tests/checks/`,
  that fails on comparing its kind outside its module, where that's
  practical, as `tests/checks/organisations.test.ts` does for an
  organisation, `tests/checks/campaign-kinds.test.ts` for a kind of
  campaign, and `tests/checks/providers.test.ts` for a provider. A kind
  whose names are distinct enough to find by name alone, such as the
  purposes of an email, is an entry in
  `tests/checks/kind-comparisons.test.ts` instead.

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
  names it is enough, as copies at each call site drift apart.
- **Tests comment the fact a fixture pins, not the fixture.** "Two MPs
  share a surname, so the match has to use the constituency", not "an MP
  list with a second Smith in it". The reader needs to know which property
  of the data the test depends on, to keep it when they change the
  fixture.
- **A comment about code somewhere else is checked from both sides.**
  Whichever side moves can break it. If they no longer match, the comment
  has the bug: fix it in the same change, or delete it.
- **A reference in the docs has to lead somewhere**
  (`tests/checks/doc-references.test.ts`), in Markdown or a comment. So
  name a file by its whole path from the top of the repo, and cite a
  heading or bold lead-in in its exact words. Plans and investments may
  name files they propose.

Keep comments short, as readers skip a long one whole, including the part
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
- **Names sort in English order**: `ORDER BY n.name COLLATE english`. The
  database's collation, `C.UTF-8`, puts capitals before lower case and
  accented letters after z. Views use the name columns, so Postgres won't
  change their collation, and each sort says it instead, in the query or
  in a sortable list's map of columns. `tests/checks/name-sorts.test.ts`
  fails on one that doesn't. A list sorted in TypeScript compares text
  with `Intl.Collator(STAFF_WORDS_LOCALE)` (`lib/staff-vocabulary.ts`),
  not `<`, which the check can't see.

### Each organisation's rows

The site serves more than one organisation from one database. Every row
belongs to one, by its `org_id`, and Postgres's row-level security limits
each query to its organisation's rows.

- **Every query is one organisation's.** `query()` and `transaction()` in
  `lib/server/db.server.ts` run each transaction as the organisation whose
  address the request was made to, under the role the policies apply to,
  `site_queries`. Work outside a request, such as a job's run or a
  webhook's call, is given its own with `inOrganisation()`, and without
  one `db.server.ts` throws before sending anything. Unit tests run as
  PauseAI UK unless they say otherwise.
- **A new table gets the column, its default and its policy**, and
  `tests/checks/database.test.ts` fails until it has them. Inserts don't
  name `org_id`, as the default fills in the transaction's organisation.
  The exceptions are `organisations`, and the person (`staff_accounts`).
  `errors_seen`'s `org_id` may be null, for an error that's every
  organisation's.
- **Keys are unique within an organisation.** A unique key on a typed value
  or an outside service's id, and a foreign key, includes `org_id`, as its
  last column, and an upsert names it: `ON CONFLICT (email, org_id)`.
- **A view is `security_invoker`**, so the policies apply through it. A
  materialised view can't have a policy, so `supporters_list_all` keeps
  every organisation's rows, and the site reads them through the view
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
  running a subquery per column for every row (`supporters_summary`). A
  list sorted or filtered by a value such a query works out can't use an
  index on that value. So keep the query's rows (a materialized view, as
  `supporters_list`) and read the kept rows. And take the page's rows
  before building their columns, or the columns are built for every row
  the sort reads.

For either, check it before calling it done, on a database filled to about
the size the real data will reach in a year:

```bash
npm run query-costs -- --full-size lib/politicians   # the tests that run the query
```

It lists each statement over 50 ms, with its plan. Tests written for an
empty database fail there, but their queries still run. A query should
read an index rather than scan the whole table, and take milliseconds. A
new table that keeps growing, or a new kind of row a page looks up by its
details, gets rows in the fill (`scripts/query-costs-full-size.sql`).

Also look at the planner's cost on a fresh, never-analysed database, which
is what the tests' databases are. Above a cost of 100,000
(`jit_above_cost`), Postgres compiles the query first where it has JIT, as
CI's image does. Compiling can take seconds for a query that runs in
milliseconds. The dev container's Postgres has no JIT, so a query too
costly for CI still passes there, and the cost is the only warning.

So the node tests price every query they run, and a test that runs one
over the threshold fails, naming it (`tests/query-costs.ts`). The
storyboard's pages run their queries in the site's own server, out of the
tests' sight, and `npm run query-costs -- --storyboard` lists theirs. Run
it when a flow is slow or times out in CI and passes here, or before
pushing a change to a query a page runs that no test does.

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
database's tables, so a migration that builds a view over the tables is
planned as production plans it.

Beyond that, no speculative indexes. An index costs every write to its
table, and is easy to add later, when a query that's actually used turns
out slow.

## Styling

The look itself (colours, type, buttons, cards) is in
`docs/style-guide.md`. Look in the component gallery before writing a
component or CSS, as the piece may exist, or need only a variant.

- **Global CSS is two files**, which the root layout imports and nothing
  else does: `styles/tokens.css` and `styles/base.css`.
- **A component owns its styles**, in a `.module.css` beside it. A page has
  no stylesheet.
- **No reaching in.** A stylesheet never selects another component's
  elements, by class, data attribute or tag. To make a component look
  different in a context, give it a prop or a variant (`Button`'s `light`,
  `Section`'s `tone`). Where a container sizes or spaces its children, the
  child reads a custom property the container sets on itself, such as
  `--container-width` or `--button-padding`. A `className` passed in is
  for the component's place in a layout (margins, position), never a
  property it sets itself. Two modules never set the same property on the
  same element: which wins would depend on which stylesheet loaded last,
  and Next doesn't promise an order.
- **`.container` sets only its sides** (its width, side margins and side
  padding), so a module class on the same element can set its top and
  bottom.
- **Every colour is a token.** No hex, `rgb()`/`hsl()` with numbers, or
  named colour outside `styles/tokens.css`, which Stylelint refuses. An
  alpha uses the `-rgb` channels: `rgb(var(--white-rgb) / 0.1)`.
- **In `components/ui/`, sizes are tokens too**, and Stylelint refuses a
  raw `px` or `rem` in a margin, padding, gap, font size or corner there
  (`docs/style-guide.md`, "Using the spacing", "When a value isn't a
  token"). The kit's files not converted yet are listed in
  `stylelint.config.mjs`, to be converted, not added to.
- **Density is a container's.** A screen of tables and filters sets
  `data-density="compact"` on itself, and the kit's pieces inside it are
  tighter. Components take no density prop (`docs/style-guide.md`,
  "Density").
- **Fields are the kit's.** Every `<input>`, `<select>` and `<textarea>` is
  one of those in `components/ui/Controls.tsx`
  (`tests/checks/form-controls.test.ts`).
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

- **A briefing is data and its kit.** Each briefing's file,
  `lib/content/pauseai-uk/briefings/<slug>.tsx`, gives its week and key
  stories as data (`defineBriefing` in `define.tsx`), and writes the rest
  with the pieces in `components/briefings/`. A new chart is a new
  component there.
- **Colours by topic.** The `--briefing-*` tokens are the design's palette,
  one a topic. A box sets `--tone` on itself (`toneStyle` in `tone.ts`),
  and what's in it draws in that colour.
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
sites' marches use are in `app/(sites)/_components/`. PauseAI UK's pages
are in `pauseai-uk/(march)/`, and the March for an AI Treaty's in
`ai-treaty-now/`.

A shared section has no organisation's words or pictures of its own: the
page that draws it hands them in (`ORGANISATION_CONTENT` in
`oxlint.config.mts`). The form is one. Each march hands it its words
(`MarchFormCopy`) and what it asks (its sign-up's `asks`, a
`MarchFormAsks`), such as whether it has to have a postal code, and the
route that takes it checks it by the same.

Each march has a page, named for its month. The next march's is the
sign-up, and a past march's is a record of it. Every march's facts are in
one table, `MARCHES` (`lib/marches.ts`), every organisation's: its Luma
event, its form, when and where it is, and its sign-up while it's to come
or its record once it's over, one of them `null`. Its date is written once,
as when it starts and ends, and every way a page says it is worked out in
its organisation's country's way. Its form's spec, its count and its pages
all read the table. `lib/content/pauseai-uk/march.ts` names PauseAI UK's,
where `march` is the next one, which `/march` leads to. The sub-site's
exceptions to the rules above:

- **One stylesheet for the sub-site.** Its components share
  `march.module.css`, beside them, written in the order its rules cascade,
  and take their classes through `m()` (`_components/classes.ts`). Its
  element styles sit inside `:where(.frame)`, and every page of the
  sub-site is in that frame (`MarchSignupFrame`), so they reach nothing
  outside it.
- **Its own fields.** The march's form's controls are its own, drawn to
  match the site's, not the kit's (`tests/checks/form-controls.test.ts`).
- **PauseCon's pages are in it.** PauseCon UK 2027's page and its
  sign-up form (`app/(sites)/pauseai-uk/(march)/pausecon-uk-2027/`) share the frame, the
  bands, the type, the orange button and the hero. What only they have is
  in a stylesheet of their own beside their components, and the form's
  fields are the kit's.
- **The March for an AI Treaty.** AI Treaty Now's site is in its own
  folder (`app/(sites)/ai-treaty-now/`), with a layout that has none of
  the site's header or footer. Its page is mostly the marches' sections,
  given its words through their props, and its stylesheet,
  `treaty.module.css`, turns the orange and the accent to its red and the
  buttons to its blue. Its form is the marches', sent to a route beside
  its page, `/register` (`docs/domain-concepts.md`, "Form entries").

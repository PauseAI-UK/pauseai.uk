# Code structure

How the code is laid out and where new code goes, for anyone starting on
it. The rules for writing it are in `docs/code-rules.md`, the database's
in `docs/database.md`, and the weekly briefings' and the march sign-up's
own in `docs/briefings-and-marches.md`. Testing is in `docs/testing.md`,
the look and how styles are written in `docs/style-guide.md`, and what the
features do in `docs/concepts/domain-concepts.md` and the docs it lists.

## The parts

The repo is one Next.js app with two faces, each a route group in `app/`:

- **The public sites**, `app/(sites)/`, one folder for each organisation,
  named by its slug (`docs/code-rules.md`, "Organisations"). PauseAI UK's is
  in three groups, each with a layout of its own. `(site)/` is the public
  site, `(march)/` is the marches' pages and PauseCon's
  (`docs/briefings-and-marches.md`, "The march sign-up"), and `(tools)/` is
  the volunteer tools, the trackers and the component gallery. What two sites'
  pages share is in `app/(sites)/_components/`.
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
styles/                   the two global stylesheets (docs/style-guide.md, "Styling")
public/                   files served as they are
  <organisation>/         a site's files: images/, and pdfs/, videos/ and data/ where it has any
  shared/images/          the pictures every organisation's staff pages show
  fonts/                  the fonts every page uses
data/                     the survey figures and signatories lib/content/ imports, and the list of the world's cities
netlify/                  database migrations and the scheduled functions
backup/                   the nightly database backup, a package of its own (backup/README.md)
proxy.ts                  answers each organisation's address from its folder, with its redirects, and turns away /staff without a session cookie
instrumentation.ts        keeps each error the server throws (docs/concepts/staff-and-jobs.md, "Errors")
instrumentation-client.ts runs in the browser before the site: lets React carry on past nodes an extension or Google Translate moved
tests/                    the storyboard, the checks of the whole repo, test helpers
  storyboard/             the Playwright suite (docs/storyboard.md, "The storyboard")
  checks/                 tests that read the whole repo (docs/code-rules.md, "Rules")
scripts/                  the gate, and database, storyboard and worktree scripts, each saying what it does at its top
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

| Feature         | What it is                                                                                                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `email`         | The sending layer: sending, the connected Gmail accounts, blocked addresses, Postmark's bounce and delivery webhooks, sending the notifications to staff, kept messages           |
| `notifications` | What waits for staff: each kind of notification, the strips and counts it shows as, how it ends, and who watches what                                                             |
| `accounts`      | Staff accounts: login, sessions, permissions, your own page                                                                                                                       |
| `asks`          | What we ask politicians: the asks, their kinds and the answers each allows                                                                                                        |
| `notes`         | The notes on a supporter's or a politician's page                                                                                                                                 |
| `letters`       | Letters to politicians and their lifecycle: sending, the letters inbox, replies, relays, threads, the one-off emails, and how a copy of something sent to many went               |
| `politicians`   | Politicians: their records, staff's edits, addresses and aliases, correspondence, the imports of each body's members, finding an MP by postcode                                   |
| `supporters`    | Supporters and the records linked into them: places, sources, contact permissions, opt-outs, form entries, sign-up uploads                                                        |
| `mailings`      | Mailings to politicians: drafts, the letter and its merge fields, who they're for, schedule, sending                                                                              |
| `campaigns`     | The Email your MP campaigns on the staff site: their list and pages, each campaign's letter and its versions, and the campaigns staff make                                        |
| `events`        | Our events: the list, tags, owners, the Luma import and webhooks, the march's and PauseFest's events                                                                              |
| `conferences`   | Conferences: named groups of our events that people sign up for together, their list, pages and form, and the sign-ups each conference's public form keeps                        |
| `open-letters`  | Open letters to universities: checking a signature's form, the link that signs, who has signed, and the signatures on a supporter's page                                          |
| `erasure`       | Erasing a supporter from every table that holds them                                                                                                                              |
| `dashboard`     | The staff home: the tiles, each loading its own numbers                                                                                                                           |
| `broadcasts`    | Broadcasts to supporters, by email and WhatsApp: the writer, who they're for, sending, replies and our answers                                                                    |
| `oversight`     | What staff check the site by: the audit log's page, the emails sent, the errors seen, what each feature's emails do about a bounce, and the health checks an outside monitor asks |
| `jobs`          | The scheduled jobs: what runs each, the schedule's calls, reading Gmail, sending, the CiviCRM and ControlAI imports, tidying the logs                                             |
| `press`         | Press coverage: what `/press` shows, the nightly press survey that finds new coverage in Google News and asks an LLM about it, and the staff Press page's finds and pieces        |
| `keys`          | Each organisation's keys to outside services: its Keys page, and whether each key works                                                                                           |

Beside the features, `_components/` has `ui/`, the staff kit, and
`shell/`, the frame every staff page sits in. `_components/email/` has the
blocked addresses' parts that need no other feature, and the connected
Gmail's.

### Which feature uses which

`FEATURES` in `oxlint.config.mts` lists each feature with the features it
may use. Every feature but `email` and `notifications` uses `accounts` (for
`requireStaff()` and `Permission`), and most use `email` and
`notifications`. Leaving those three out, each row uses only rows below it, but for `events`, which is listed with `keys`:

```
keys          jobs
jobs          every feature whose work a job does
oversight     asks, supporters, politicians, letters, broadcasts
broadcasts    asks, supporters, politicians, letters, mailings, campaigns
conferences   events, supporters, mailings
open-letters  supporters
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
accounts      email, notifications
email         notifications
notifications nothing
```

So a feature is a layer, and a change low down (`letters`) can reach
everything above it, while one high up (`broadcasts`) reaches little. A
review runs only the storyboard flows a change can reach
(`docs/storyboard.md`, "Which flows a review runs"), so keeping each feature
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
- **Notifications are below the sending layer.** Sending opens one, when a
  politician's address is blocked or Google disconnects a Gmail, and
  opening one emails it. So what a notification is, its strips and its
  counts are `notifications`, and `notify()`, which opens one and emails
  it, is the sending layer's (`lib/email/notify.server.ts`).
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
| a page                                   | `page.tsx` in its route: its metadata, data loading and the order of its sections, nothing else (`docs/code-rules.md`, "Pages are thin")                                                                                      |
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
| a call to an outside service             | its binding in `lib/server/outside-services/`, and its canned answers, its fake, in `lib/server/fixtures/fakes/` (`docs/code-rules.md`, "Outside services")                                                                   |
| a route that needs a URL                 | `app/api/`                                                                                                                                                                                                                    |
| a redirect                               | the organisation's list in `lib/redirects.ts` (`docs/code-rules.md`, "Redirects are the proxy's")                                                                                                                             |
| a scheduled job                          | its function in `netlify/functions/<job>/`, its work in the app, run by `lib/jobs/jobs.server.ts` (`docs/code-rules.md`, "Scheduled jobs")                                                                                    |
| a schema change                          | a new migration in `netlify/database/migrations/` (`docs/development.md`, "Adding a migration")                                                                                                                               |
| a test of one file                       | beside it, named for it: `x.test.ts`, `x.server.test.ts`, `Component.browser.test.tsx`                                                                                                                                        |
| a test of the whole repo                 | `tests/checks/`                                                                                                                                                                                                               |
| a flow a person takes                    | the storyboard, `tests/storyboard/` (`docs/storyboard.md`, "The storyboard")                                                                                                                                                  |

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
  Words that far more of the site reaches than the feature's
  others are in a file of their own beside them, so changing the others
  reaches less: supporters has the few that name one
  (`lib/supporters/shared-copy.ts`) and its jobs' problems
  (`lib/supporters/problems-copy.ts`).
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
- **A staff page's address** is written only by its helper in `staffHref`
  (`lib/staff-links.ts`): a link, a redirect, SQL or a test takes it from
  there, such as `staffHref.supporter(id)`. A new page adds its line, and
  `tests/checks/staff-addresses.test.ts` fails on an address written out
  anywhere else.
- **March to Freeze AI's address** is written only in its entry in
  `lib/organisations.ts`, as it may change. Code and tests take it from
  `ALLIANCE_HOST` or `ALLIANCE_ORIGIN` (`lib/site-hosts.ts`), and
  `tests/checks/alliance-address.test.ts` fails on it anywhere else but
  the docs.
- **A sentence with a link in it, or words in bold or as code**, is kept
  whole, with its marks (`lib/marked.ts`): what another site's screen says
  between `**`, such as `**Spam Complaint**`; what to type between
  backticks, such as `` `postmark` ``; and a link as
  `[your calendars](calendars)`, with a name in the round brackets, not an
  address. A part whose words aren't the copy's, such as someone's
  address, is its name in curly brackets, `{address}`. Its component shows
  it with `Marked` (`components/ui/Marked.tsx`), handing it what draws each
  named part. A sentence is never split into pieces around one.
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

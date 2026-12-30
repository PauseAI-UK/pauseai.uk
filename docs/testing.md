# Testing

How this site is tested, and the rules for new code. The storyboard, the
Playwright suite that drives every flow, is in `docs/storyboard.md`.

## The layers

| Layer           | Tool                                            | Tests                                                                                                                                            | Files                                      |
| --------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Logic           | Vitest, `node` project                          | `lib/`, the route handlers and Server Actions in `app/`, `netlify/`, `scripts/`, `next.config.ts`, `proxy.ts`, and the checks in `tests/checks/` | `*.test.ts` (or `.tsx`) next to the code   |
| Components      | Vitest, `browser` project (real Chromium)       | every component                                                                                                                                  | `*.browser.test.tsx` next to the component |
| Pages and flows | Playwright, the storyboard (`desktop`, `phone`) | every route loads cleanly, and every flow a person takes, end to end on fixture data                                                             | `tests/storyboard/`                        |

**Vitest Node** is for anything that doesn't need a DOM. **Vitest Browser
Mode** renders a component on its own in real Chromium, so layout, canvas,
`matchMedia` and the clipboard all behave as they do for users. Its
Chromium resolves no address but this machine's (`vitest.config.mts`), so
a test that would load a real page from the internet, such as an iframe
given a real address, fails on every run. Stub what it would load instead.

**Playwright** runs against a real production build, so it is slower. Use
it only for what Vitest can't see:

- `page.tsx` and `layout.tsx`, which `tests/storyboard/public-pages.spec.ts`
  loads for every public route;
- redirects, navigation, scrolling and hash links;
- the onboarding iframe;
- anything remembered from one page to the next.

## Coverage

`npm test` runs both Vitest projects and makes one report in `coverage/`.
It fails, as CI does, if any file is under 100% in statements, branches,
functions or lines (`thresholds` in `vitest.config.mts`). A plain
`vitest run`, or one project by itself, doesn't check coverage, so it can
pass while CI fails. The config's comments say which files the report
leaves out, and why. What follows for the code:

- **Code that needs a browser is tested in the browser project**, even when
  it isn't a component, in a `*.browser.test.ts` file beside it.
- **Defensive data checks are functions.** A module-level guard over static
  data can't fail in a test, so it lives in an exported function that tests
  call with bad input (`checkPeople`, `checkPostAuthors`).
- **No ignore comments** (`tests/checks/coverage-ignores.test.ts`). If code
  is hard to reach, test it in the browser project, or restructure it so it
  can be tested.
- **A fake is tested for how it behaves.** The fakes that answer for
  outside services in a fixture build (`lib/server/fixtures/`) are outside
  the report, so one that flows rely on has tests of what it does, and none
  just to reach its lines.
- **A page has no branches.** `page.tsx` and `layout.tsx` are outside the
  report, as async server components can't render in Vitest, so
  `tests/checks/thin-pages.test.ts` fails on a choice in one. The choice
  goes in a component or a `lib/` helper, where the gate covers each way it
  can go (`docs/code-rules.md`, "Pages are thin").

While writing tests, `npm run test:changed` is quicker. It runs the tests
for the files changed since `origin/main`, and lists what in those files
isn't covered. It reports coverage even when a test fails, which
`npm test` doesn't, as Vitest skips the report, and the thresholds with
it, when any test fails. It isn't the gate. `npm test` is, over every file.

Because a failing test hides the coverage, a check that's meant to fail for
days isn't a Vitest test. The check for placeholder copy is a command of its
own, `npm run placeholders`, so a branch whose copy waits for approval
still has its coverage checked.

CI splits the tests between several jobs and merges their coverage
(`scripts/merge-coverage.mjs`). Each job maps a file a little differently,
so a file can pass `npm test` here and fail that merge, and CI's failure
names only the file and a percentage. `npm run coverage:ci -- <run id>`
prints what that run left uncovered, by line.

A branch reached only when a timer or a connection happens to go one way
passes on a quiet machine and fails CI on a loaded one, on a pull request
that never touched it. `npm run coverage:timing` finds these, and CI runs
it every night (`.github/workflows/coverage-timing.yml`). Each one it finds
wants a test that reaches it on purpose.

## Mocking

Mock only where the site calls an outside service. All such calls go
through `outsideFetch` (`docs/code-rules.md`, "Outside services"), and
the canned responses are each service's fake, in
`lib/server/fixtures/fakes/`.

- **Vitest Node:** MSW (`tests/fixtures/msw.ts`) answers every outside
  request from the fakes. A request with no fake gets a network error and
  fails the test, whatever the code does about the error, so none reaches
  the internet. To test a different response, use
  `server.use(http.get(...))` in the test, with every field the service
  gives, as the binding fails on an answer without one it reads.
  `wholeLumaEvent()` and `wholeLumaGuest()`
  (`lib/server/fixtures/luma-shapes.ts`), `lumaEventPage()` and
  `lumaGuestsAdded()` (`tests/luma-answers.ts`), `wikidataOf()`
  (`tests/wikidata.ts`) and `inboundEmail()` (`tests/postmark-webhooks.ts`)
  fill in the ones a test doesn't care about.
- **An answer the site refuses** for its shape fails the test too, where the
  code reports it and carries on: a test that expects nothing back would
  otherwise pass on it for the wrong reason. A test that's about such an
  answer takes it, with `takeRefused()` (`tests/refused-answers.ts`).
- **Vitest Browser:** components receive data as props, so pass fixture data
  in. `next/navigation` is mocked in `tests/vitest.setup.browser.tsx`, since
  there is no Next router. Every test starts at the storyboard's moment,
  16 October 2026 (`FIXTURE_NOW`), so a fixed day in a test stays ahead of
  today or behind it whenever the test runs. A test that needs another
  moment fakes its own; one that fakes timers fakes `Date` with them if it
  reads today, as faking only timers puts the real date back. A label or a
  text given as a string is matched whole: for part of one, give a pattern
  (`getByLabelText(/^ZIP code/)`). `toHaveTextContent()` matches the whole
  text too, and takes no pattern, so for part of a text look for it with
  `getByText(/…/)`. A click or a fill of what isn't there fails after ten
  seconds (`actionTimeout` in `vitest.config.mts`).
- **Playwright:** the build runs with `DATA_FIXTURES=1`, so `outsideFetch`
  answers from the fakes, and a page renders the same data every time. Use
  `page.route` only for browser requests that mustn't really happen, such
  as a form sent to another site. The storyboard's fixtures
  (`tests/storyboard/fixtures.ts`) already stand in for what a page loads
  from other sites, as analytics, embeds and pictures from elsewhere vary
  between runs.

Don't stub `fetch` globally, and don't mock our own modules to make a test
pass. Mocking one of our modules is fine at an edge the test can't
otherwise watch or break: the collateral tool's file downloads, an image
that fails to load, or a check result a real design can't easily produce.
Wrap the real module (`importActual`) and replace only that one function.

Two things a request gets from Next and React need a stand-in in Node tests:

- **`next/headers`** can't run outside a request, so Node tests of code
  that calls `requireStaff()` mock it with `tests/next-headers.ts`, and put
  the session cookie in its `requestCookies`.
- **React's `cache()`** memoizes only while React renders a request, so in
  Node tests it calls straight through. `tests/request-cache.ts` memoizes
  as React does within one request, until `newRequest()`, for a test that
  shows a page's loaders query once.

## Email

Emails go through Postmark's HTTP API or Gmail's, each through
`outsideFetch` like any other outside service
(`lib/server/outside-services/`).

- **No Postmark library.** The `postmark` npm package makes its own HTTP
  requests, which would bypass the fixtures in a Playwright build.
- **No Mailpit or other mail catcher.** We send through Postmark's and
  Gmail's APIs, not SMTP, so a mail catcher would test a different path from
  production.
- **Vitest checks what we sent.** Tests read the request MSW received.
  `recordGmail()` (`tests/gmail-sends.ts`) records what goes by Gmail, and
  `notifications()` (`tests/notifications.ts`) what Postmark is asked to
  send to staff.
- **Playwright reads an outbox.** A fixture build also writes each outgoing
  email to a mail file in `OUTBOX_DIR` (`lib/server/fixtures/outbox.ts`),
  and each WhatsApp text to a text file there
  (`lib/server/fixtures/whatsapp-outbox.ts`). This is test-only plumbing,
  with no production route or table.
- **The storyboard pictures them.** `emailFrame`
  (`tests/storyboard/email-frame.ts`) shows an email from the outbox as a
  frame, and `textFrame` (`tests/storyboard/whatsapp-steps.ts`) shows a
  text as the supporter gets it. A frame is what was sent, not how Gmail or
  Outlook draw it.
- **Gmail and Outlook are checked from the HTML.** `lib/letters/format.test.ts`
  and `lib/email/plain-email-html.test.ts` run the HTML through doiuse-email
  (the Can I email tables, https://www.caniemail.com) for every Gmail and
  Outlook app, and fail on anything they don't support. A paid service that
  pictures the real apps gives pictures that vary run to run, so it isn't
  in CI.
- **Checking real sending by hand.** On previews and the live site, use the
  test MP (postcode ZZ99ZZ). Postmark's test token `POSTMARK_API_TEST`
  accepts messages without delivering them.

  For a real bounce, write to Bouncy McTestface MP (ZZ99ZH). Their address,
  `no-such-mailbox@pauseai.uk`, doesn't exist, so pauseai.uk's mail server
  refuses it, whichever service sends the letter. The letter shows as
  bounced on its campaign's page. The site then blocks the address, so the
  next letter to it waits until staff unblock it at
  `/staff/politicians/addresses-to-fix`. Postmark's own addresses at
  `bounce-testing.postmarkapp.com`, such as `hardbounce@` and `softbounce@`,
  also produce real bounce webhooks. None is used in CI.

## The component gallery

The gallery shows every component, and each of its major variants, rendered
on fixture data, a page per group. `/gallery` lists the groups, and
`/gallery/<group>` (`/gallery/ui`, `/gallery/staff-letters`) shows one
group's components. It exists only in fixture builds (`DATA_FIXTURES=1`).
Production answers 404, and the pages are noindex.

- **Look there first.** Before making a component, find out whether one
  already does the job, and how the site's pieces look side by side. With
  `DATA_FIXTURES=1` in `.env.local`, `npm run dev` serves it at
  http://localhost:3000/gallery.
- **Where examples go:** one entry per component, an `Example`
  (`app/(sites)/pauseai-uk/(tools)/gallery/_components/types.ts`), in a file
  of examples beside the component or in one of the gallery's own.
  `tests/checks/gallery.test.ts` fails if an exported component has none.
  - A component in a staff feature's folder
    (`app/(staff)/staff/_components/<feature>/`) has its examples beside
    it. `Component.gallery.tsx` exports the examples of every component
    `Component.tsx` exports, as `componentGallery` (`KeepSignedIn.gallery.tsx`
    exports `keepSignedInGallery`), and a group's file in the gallery's
    `_examples/` imports that list and puts it where it goes in the group.
    Next can't look for these files as the page runs, so the check fails
    on one that no group imports.
  - Any other component may have its examples in the group's own file
    instead, `app/(sites)/pauseai-uk/(tools)/gallery/_examples/<group>.tsx`.
  - Examples that need state or callbacks go in a `"use client"` file
    beside the examples (`Component.gallery.client.tsx`, or the group's
    `.client.tsx`), as client components whose props, if any, are plain
    values, which a server component can pass.
  - Example data that the gallery and the component's tests share, or
    that other features' examples build on, is in `Component.examples.ts`
    beside it (`exampleAsks` in `AsksList.examples.ts`). A feature's
    examples use its own data.
- **A major variant** is a prop that changes how the component looks (a
  `variant`, a size, with and without an image). States someone reaches by
  using a page (open, submitted, an error) belong in the storyboard's
  flows, not here.
- **Callbacks do something.** A controlled input sits in `<Controlled>`,
  which holds its value and shows it. An action gets `log("onSave")` from
  `<Logged>`, which lists each call and its arguments under the component.
  Both are in the gallery's `_components/wiring.tsx`.
- **Example data is test data:** obviously fake names, addresses and
  text, as in the browser tests, not copy.
- **A link in an example goes to a page the site has.** Each component is
  pictured alone and in view, as a visitor sees it, so Next fetches a link
  ahead, and a fetch that fails fails the flow.
- **To check a component by eye**, picture its group on both viewports, a
  frame per component, and open the PNGs that `--paths` prints:

  ```bash
  npm run storyboard -- --no-main --no-open --paths gallery -g 'gallery: ui$'
  ```

  Drop `--no-main` to see main's beside it. A review pictures the frames a
  change reaches, in every group, so a change to a shared component shows
  wherever it's used (`docs/storyboard.md`, "A gallery flow in part").

- **No frame depends on where it's drawn**, and a check keeps it so.
  `npm run storyboard:determinism` pictures every group twice, the second
  time with a little space above the first component, and fails naming
  each frame that differs. The gate runs it after the storyboard when a
  file that decides how frames are pictured has changed (`PICTURING` in
  `scripts/gate.mjs`). CI doesn't, as it takes no pictures. Run it on main
  now and then too: a new Chromium can find a new way for a picture to
  depend on its place.

## The database

Code that reads or writes the database is tested against a real Postgres,
not a mock.

- **Each test file gets its own database.** Wrap the tests in
  `describeWithDatabase` and call `useTestDatabase()` (`tests/database.ts`).
  It copies a migrated template database, empties every table before each
  test but those whose rows the migrations seed, and drops the copy
  afterwards. So a new table needs nothing adding.
- **Jobs that can overlap** (a scheduled run and a press on its page) are
  tested running at once: `atOnce()` (`tests/at-once.ts`) starts several
  runs together on the test file's database, and the test checks each
  letter, guest or message was handled once.
- **A test keeps to the schema the migrations make**, so what it proves
  holds for the site's. To reach a failure, it injects one at a seam:
  `vi.mock` of the module, with `importOriginal` passing the real functions
  through, and one made to reject once with `mockRejectedValueOnce`. An
  Oxlint rule (`SCHEMA_CHANGE_RULES` in `oxlint.config.mts`) fails a test
  whose strings alter, drop or create a table or the like.
- **A data migration gets a test while its tables are still changing.** A
  migration that moves or reshapes rows, not only tables, is tested with
  `useDatabaseUpTo()`:
  1. it makes a database with the migrations up to the one before;
  2. the test fills it with rows shaped the old way;
  3. `migrate()` applies the migration and every migration after it;
  4. the test asserts on today's schema.

  So the test also checks that later migrations, and today's code, cope
  with data shaped the old way. It's slower with each migration added, so
  once production has run the migration and nothing is changing the tables
  it touched, delete its test. `netlify/database/migrations.test.ts` still
  applies every migration to an empty database.

- **Where Postgres is.** The tests, and the storyboard, look for the server
  in this order:
  - `TEST_DATABASE_URL`, from the environment or from that one line of
    `.env.local`: `db-test` in `docker-compose.yml`, say;
  - without it, the usual `PG*` variables;
  - without `PGHOST`, the checkout's own server (below), started if it
    isn't running;
  - where that can't start (no `initdb` on the PATH), the local server's
    socket in `/var/run/postgresql` or `/tmp`, or else localhost.

  When no server answers, the tests stop, saying where they looked and
  what to do.

  **Each checkout has a server of its own**, with its files in memory
  (`scripts/own-postgres.mjs`). Its tests, its storyboard and the fixture
  builds share it, and another worktree's are on another. It's in memory
  because dropping a database makes Postgres first write every changed
  page on the server to disk, and on a busy disk every test dropping a
  database waits on that. The first thing in a checkout that needs a
  database starts the server, and it stays up for the next run.
  `npm run db:own` starts it and prints the `PG*` variables that reach it,
  and `npm run db:own -- psql` opens psql on it. So in the dev container
  nothing needs setting or starting.

- **Netlify's build has no Postgres**, so `npm run build` skips these tests
  there (`NETLIFY=true`). CI runs them.
- **The storyboard** gives each flow a copy of a template database (`docs/storyboard.md`,
  "Every flow stands alone").
- **A query the tests run is priced**, and the test fails if the planner
  prices it over the threshold at which CI's Postgres compiles a query
  before running it, which can take seconds there (`tests/query-costs.ts`;
  `docs/database.md`, "How fast a query has to be").

## CI's image

CI's Test and Storyboard jobs run in an image of the repo's own
(`.github/ci-image/Dockerfile`), so a job installs nothing with apt. The
image is in GitHub's registry, tagged with its Dockerfile's hash, and
`ci.yml` names that tag (`tests/checks/ci-image.test.ts` fails when it
doesn't). `.github/workflows/ci-image.yml` builds and pushes it when the
Dockerfile changes.

CI's jobs start at once, so on a pull request that changes the Dockerfile
they may look for the new tag before it's pushed: rerun them once "Build
CI's image" has passed. Both workflows are in `.github/workflows/`, so a
maintainer pushes the change.

## Rules for new code

- **A test of what an organisation hasn't got** uses one made for tests
  (`tests/organisations.ts`), never March to Freeze AI's parts as they
  stand, as it breaks when they grow.
- **A flaky test is fixed at once**, Vitest or Playwright, by whoever
  finds it, in the branch they're on, even when that branch has nothing
  to do with it. A test that sometimes fails, or a frame that sometimes
  differs, teaches everyone to ignore it, and then it hides a real
  failure. Never retry, skip or loosen it to get past it; find why it
  varies.
- New logic in `lib/` ships with its `*.test.ts`, named for its module
  (`x.server.test.ts` for `x.server.ts`), and a new component with its
  `*.browser.test.tsx`, in the same PR.
- **Tests find elements the way a person does**: by role and accessible
  name, label or text (`getByRole`, `getByLabelText`, `getByText`), or by
  the attributes the markup has for its state (`aria-expanded`,
  `aria-pressed`, `data-active`). Where there's nothing semantic to find,
  such as a chart's parts, use a `data-testid`. Never select by a CSS
  module's class (its name is hashed) or import one into a test. To check
  something visual, read its computed style, since a component's module
  loads with it.
- **A new component gets an example in the component gallery**, one per
  major variant. Look at it there on both viewports before calling it done
  ("The component gallery", above); the storyboard then pictures it in
  every review.
- **Rows a job writes come from the job** (below), or
  `tests/checks/job-rows.test.ts` fails.
- **A new table says whether it holds something of a supporter**: it gets
  an entry in erasure's register, and a row in the register's test, or a
  line among the tables that hold no one, or
  `tests/checks/personal-tables.test.ts` fails
  (`docs/code-rules.md`, "Naming and data").
- A new page needs nothing extra: the route list picks it up. A new dynamic
  route (`[slug]`) needs an example in `tests/routes.ts`.
- Run `npm run storyboard` on any PR, and look over every changed frame on
  both viewports (`docs/storyboard.md`, "Rules for flows").

The checks in `tests/checks/` hold the rest, and each says what it's for
in its opening comment. The ones a new piece of code meets most:

| Rule                                                                                                                                   | Check                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| A page has no branches                                                                                                                 | `thin-pages.test.ts`                                                      |
| The site's header and footer are drawn only by `SiteFrame`                                                                             | `site-frame.test.ts`                                                      |
| A caught error is rethrown or reported with `problem()`, and every job runs as a run of the import log (`docs/code-rules.md`, "Rules") | `caught-errors.test.ts`, `problem-reporting.test.ts`, `cron-runs.test.ts` |
| A field an outside service can leave out has a comment saying when (`docs/code-rules.md`, "Errors")                                    | `answer-shapes.test.ts`                                                   |
| A module's name says where it runs (`docs/code-structure.md`, "Where code runs")                                                       | `runs-where.test.ts`                                                      |
| A staff page, route handler or Server Action calls `requireStaff()` first, each exported action for itself                             | `staff-auth.test.ts`                                                      |
| A staff component sets no width of its own (`docs/staff-pages.md`, "Staff pages")                                                      | `staff-widths.test.ts`                                                    |
| A staff page says which kind of page it is, and where it is under the navigation (`docs/staff-pages.md`, "Kinds of page")              | `staff-page-kinds.test.ts`                                                |
| A dynamic route has an example                                                                                                         | `tests/routes.test.ts`                                                    |

### Rows a job writes

A row that a job or a webhook writes in production comes, in a test, from
that job or webhook, fed by the fake of the outside service it reads. It
isn't the test's own copy of the job. A copy drifts from the job, so a flow
shows staff a state production never reaches. A copy also skips what the
job works out on the way, such as which supporter a guest is, or which
letter a reply answers.

| Rows                                                             | Come from                          | In a flow                                                | In a Vitest test                                                        |
| ---------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------- |
| Luma events, people, guests and hosts                            | the Luma import                    | `importFromLuma` (`tests/storyboard/supporter-steps.ts`) | `importFromLuma` (`tests/database.ts`)                                  |
| supporters and their links                                       | linking, after a form or an import | a form's own route, or an import                         | `importFromLuma`, or a form's server code                               |
| replies to letters, mailings and broadcasts, and one-off threads | reading Gmail                      | `deliverReply` or `deliver`, then `readInbox`            | `deliverToGmail`, then `readGmail` (`lib/jobs/gmail-reading.server.ts`) |
| a reply to an old letter                                         | Postmark's inbound webhook         | `inbound` (`postmark-steps.ts`)                          | `webhookRequest` (`tests/postmark-webhooks.ts`)                         |
| a broadcast's copies, and email sends                            | sending                            | `runSending` or `runQueue`                               | the sending function                                                    |
| what became of a copy                                            | Postmark's and WhatsApp's webhooks | `postBounce`, `postWhatsAppWebhook`                      | the webhook's handler                                                   |

The events and guests on the fake Luma calendar are a test's own
(`lib/server/fixtures/flow-luma.ts`), built with `lumaEvent` and
`lumaGuest` (`tests/luma-calendar.ts`). The fake Gmail keeps a mailbox for
each account a test delivers to (`lib/server/fixtures/letters-inbox.ts`).

A row stays hand-written only for a state no job reaches in a test's
time. Examples are thousands of sends for a daily limit, or a send stopped
part-way that Postmark or WhatsApp left over hours.
`tests/checks/job-rows.test.ts` lists each such row with why.

A row a test does write is built with `tests/build.ts`, by `addRow` in a
Vitest test (`tests/database.ts`) and `addRowTo` in a flow
(`tests/storyboard/rows.ts`). It fills the columns a test leaves out with
valid defaults, so a test names only what it's about. It's typed by the
schema, so the type check finds every row that names a changed column.

## Commands

The ones used most while working. `package.json` has the rest, and each
script in `scripts/` says what it does at its top.

```bash
npm run gate              # the CI gate: the fast checks on the changed files, then everything CI runs (below)
npm run test:changed      # the tests for the files changed since origin/main, and what in those files isn't covered
npm test                  # both Vitest projects, with the coverage gate
npm run test:node         # one Vitest project, or test:browser for the other, without coverage
npm run test:storyboard   # every flow, without screenshots, as CI runs them
npm run storyboard        # the review: the flows a change can reach, with screenshots, against main
npm run test:report       # Playwright's report of the last run, with the trace of a failed flow
```

- `npm run build` runs the types and the Node project first, then
  `next build`. Only the Node project, because Netlify's build has no
  browser. The linters are left to CI, which requires them before a merge.
  It leaves out the placeholder check too, so a branch with placeholder
  copy still gets a deploy preview.
- Browser tests need Chromium: `npm run browsers` (`docs/development.md`, "What you need").

### `npm run gate`

`npm run gate` (`scripts/gate.mjs`) is what a branch has to pass before
it's done: the fast checks on the files it changes, then everything CI
runs. It takes a few minutes, so run it in the background ("Long runs in
the background", below).

**The fast checks** take seconds. Prettier writes the files changed since
the branch left `origin/main`, committed or not, and nothing is fetched.
Then the types and the linters check them, with the migrations' order and
that the checkout has what the rest needs: the packages the lockfile says,
Postgres's commands and Playwright's browsers, with all that's missing
said at once (`scripts/checkout-ready.mjs`). If one fails, the gate
stops: the slow part would only wait on the same mistake. `--fast` stops
after them anyway.

**What CI runs** goes in lanes at once, as CI's jobs do. Its storyboard is
the review, of the flows a change can reach (`docs/storyboard.md`,
"Which flows a review runs"), so it counts for the review too, and finds nothing to run if one
has already run on the same code. `--no-storyboard` leaves it out, for use
while making changes. `npm run build` isn't run: it repeats the types and
unit tests, and the storyboard builds the site.

Each command has a time limit, and its output goes to
`tmp/gate/<command>.log`. A command stopped at its limit exits 124, as
`timeout` does. If the machine's load was over its cores then, the table
says so, as the load may have stopped it rather than the code: run that
check again alone. On a machine with few cores, or one already busy, such
as one serving a branch, the storyboard waits until the other lanes are
done, and the gate says why.

The gate ends with the last lines of each failed command's log, then a
table of every command's exit code, time and log, and it exits 1 if any
failed. Go by those exit codes, not by a search of the output: `npm test`
can report every test passing and still fail on coverage. A branch with
placeholder copy fails `npm run placeholders` alone, so the table still
shows whether its tests and coverage pass.

**What can run at once in a checkout.** The gate, a storyboard review,
`npm run test:storyboard` and `npm run query-costs -- --storyboard` all
build the site into `.next`, and each would overwrite the others' build.
Run one of them at a time in a checkout. Another worktree has its own
`.next`. A served branch (`npm run serve`) builds into `.next-serve`, so
it runs beside any of them.

**The gate's status.** `npm run gate` says how each of its commands stands
in `tmp/gate/status.json` (`statusWriter` in `scripts/gate.mjs`), for the
same readers as the storyboard's progress (`docs/storyboard.md`,
"The storyboard's progress"). Each step is `waiting`, `running`, `passed`, `failed` or `skipped`,
and `groups` sums the steps up as the three things worth watching:

- `test`, the unit tests with coverage;
- `flows`, the gate's storyboard, which is the review;
- `checks`, everything else, which is quick.

Only the groups this gate is running are there. `commit` is the one the
gate started on: its result is of the code as it is now only while that's
still the checkout's commit. Like the storyboard's file, the gate is going
while `ended` is false and `pid` is alive.

**Running part of the gate.** `--only` runs one group or more
(`--only test`, `--only checks,flows`) and nothing else. If the last gate
ended on the same commit, the status keeps how its other steps stood, and
their logs, so the groups not run still show. Running `npm test` or a
linter by itself leaves the status alone, so run it this way when it
should show.

### Long runs in the background

A run left in the background (`npm test`, the storyboard) that freezes or
dies without a last line can look like one still working. So give each a
limit, and check on it when it's due:

```bash
timeout 30m npm run gate > tmp/gate.out 2>&1          # its commands have limits of their own (above)
timeout 15m npm test
timeout 15m npm run test:storyboard
timeout 25m npm run storyboard -- --no-open           # longer the more flows the change reaches, and up to twice that when it has to run main for them
```

`timeout` stops the run at the limit and exits 124, so a run that ends that
way froze rather than failed. Write each run's output to a file, and its
exit code after it. When the time it usually takes has passed, look at the
file. A run whose output hasn't moved in minutes is stuck, so stop it and
find out why, rather than waiting for the limit.

A storyboard check waits a good while for what it expects
(`expect.timeout` in `playwright.config.ts`), so a busy machine's slow
server isn't taken for a failure. The cost falls on a change that breaks
many flows: each takes that long to fail, and a review can run for many
minutes before it ends. So watch its output as it goes, not only its end.
Once several flows have failed on the same thing, stop the run and fix that
first.

Every Vitest test and hook has the same time limit, long enough for a
machine running several gates at once (`tests/limits.mts`). It's there to
end a test that waits for what never comes, so don't give one a shorter
limit of its own.

A Vitest test file that's stuck stops the run itself, failing it and naming
the file, once none of its tests has finished for some minutes
(`tests/hung-files.mts`). A test's own limit can't fire once its page is
stuck, as when a component whose effect sets state every time it runs
renders for ever. Run the named file on its own to find the test.

A storyboard run that was stopped can leave its fixture server
(`next-server`) on the checkout's port, taking connections without
answering. The next run stops it (`docs/storyboard.md`, "The server and its port").

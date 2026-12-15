# Testing

How this site is tested, and the rules for new code.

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
  can go (`docs/code-structure.md`, "Pages are thin").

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
through `outsideFetch` (`docs/code-structure.md`, "Outside services"), and
the canned responses are each service's fake, in
`lib/server/fixtures/fakes/`.

- **Vitest Node:** MSW (`tests/fixtures/msw.ts`) answers every outside
  request from the fakes. A request with no fake fails the test. To test a
  different response, use `server.use(http.get(...))` in the test.
- **Vitest Browser:** components receive data as props, so pass fixture data
  in. `next/navigation` is mocked in `tests/vitest.setup.browser.tsx`, since
  there is no Next router.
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

## The storyboard

One Playwright suite, `tests/storyboard/`, drives the site's flows end to
end on a fixture build. A spec file is a **section**, a test a **flow**, and
each `await frame(page, "caption")` a **frame**: a caption and, when
screenshots are on, a screenshot. The checks go between the frames. The
tests know nothing about main.

A frame makes two checks of its own, the storyboard's only checks of
layout. Both run with screenshots on or off, so CI's run fails on them too.

- **A date on two lines.** On the desktop, a frame of a staff page fails
  its flow if a date in one of the page's tables is on two lines
  (`tests/storyboard/table-dates.ts`). The fix is in the table, not the
  flow (`docs/style-guide.md`, "Lists").
- **Something beside words that isn't level with them.** On any page, a
  frame fails its flow if something marked as lined up beside words
  (`data-beside`), such as a small icon or a numbered circle, isn't level
  with them (`tests/storyboard/icons-level.ts`). How to line one up is in
  `docs/style-guide.md`, "Lining something up with words".

Each spec file declares its section after its imports, as the `Section`
type in `tests/storyboard/report/frames.ts` says: its name on the review
page, the heading it goes under, and its place there. The review reads the
declaration from the file's text, so write it in the form the other spec
files have. A new spec file also needs a line in "What the storyboard
covers", below.

### How a flow is told

The review page reads as a story of each flow, for anyone who has used
the site or the staff pages, in three kinds of words:

- **The title** names the flow, like a chapter heading, as the review's
  sidebar lists it: "The letter bounces", "Automatic replies", "An MP who
  has signed (ZZ99ZS)". It's a few words in sentence case, with no full
  stop, and it doesn't try to say what happens, which the story does. It
  uses the words on the site, not the code's: "Log in", "Connect Gmail",
  "Addresses to fix", never "RSC payload", "Server Action" or "hydration".
  It's unique in its section, as the review pairs a flow's frames with
  main's by section, title and caption.
- **A caption** says what the frame pictures, and no more: "The letter's
  page", "The email staff get".
- **The story**, `story("…")` (`tests/storyboard/frame.ts`), says what
  happens and why, a line or two at a time: one at the start of the flow,
  and more between the frames. The page shows each line above the next
  frame. Write each line where it happens in the spec, so the code and the
  story read together.

They're written from the point of view of the person using the site, a
supporter or staff, in the words the site and the staff pages use
(letters inbox, relayed, blocked address, mailing, ask), and plainly: what
happens, not how the test fakes it. A fixture, a route or a webhook is
named only if a person would see it. For example:

```ts
test("The letter bounces", async ({ page, request, flowDatabase }) => {
  story("Jane writes to an MP whose address bounces her letter. The address is blocked, and staff get an email.");
  // … the letter, and its bounce
  await emailFrame(page, alert, "The email staff get");
  story("Jane is told, in the thread of her copy, that her letter hasn't reached her MP.");
  await emailFrame(page, notice, "The email Jane gets");
```

### What a frame pictures

A frame pictures the whole page when the page is at the top, so its layout
can be looked over. Once a person, or a step, has scrolled, or while a menu
or a dialog is open, it pictures only the window, as where they are is then
the point. `frame()` in `tests/storyboard/frame.ts` has the rest.

### Running it

```bash
npm run test:storyboard   # CI's run: desktop runs every flow, phone only those tagged @phone; no screenshots
npm run storyboard        # the review, and the gate's storyboard: the flows this branch's change can reach, both viewports, screenshots, against main's frames
npm run storyboard -- --plan   # which flows the review would run, and why, running none
npm run test:report       # Playwright's own report, with the trace of a failed flow
```

Run one section with `npm run test:storyboard -- staff-login`, or one flow
with `-g "Logging in with Google"`.

A failed flow's trace (`trace.zip`, in its folder under `test-results/`)
has each step, its error, the console and the requests, here and in CI's
report. It has no screen recording, nor a copy
of the page at each step, as recording those for every flow costs the run
too much. When a failure needs them, rerun the flow with `--trace on`:
`npm run test:storyboard -- -g "Logging in with Google" --trace on`.

A trace doesn't say where an error its page logged came from. With
`STORYBOARD_NETWORK_LOG=1`, a flow writes a log to
`test-results/storyboard-network/` of each request, each Server Action's
answer, the console, and each uncaught exception with its stack
(`logNetwork`, `tests/storyboard/fixtures.ts`). Run the one flow with it.

**The server and its port.** The storyboard builds and starts the site
itself on this checkout's own port, or reuses this checkout's server if
one is up there (except in CI). The port comes from the checkout's path
(`tests/checkout.mjs`), so each worktree has its own, and none is the dev
server's. `npm run worktree -- --ports` prints this checkout's. A run
first stops this checkout's server if it was built from other code
(`scripts/fixture-server.mjs`). Where it can't find that server's process,
as on a Mac, it says so, and you stop the `next-server` on that port
yourself.

### The review

The review (`npm run storyboard`, `scripts/storyboard.mjs`) is for looking
at what a change does to the pages. It pictures the flows that the files
this branch changes from main can reach ("Which flows a review runs",
below), on both viewports, sets each frame beside main's, and opens a page
of them. Main is where this branch left `origin/main`, the merge base a
pull request compares with, and nothing is fetched. The script's header
lists its switches.

It doesn't check that every flow still works. Nor does CI on a pull
request, which runs the flows the change can reach ("Which flows CI runs",
below); main's CI does, after the merge. `npm run test:storyboard` runs
every flow without pictures, for a change that might break flows it
doesn't reach.

A difference never fails the review. Only this branch's checks do, and the
exit code is theirs. So a review shows nothing until someone has looked at
its frames:

- **Changed** is each frame that differs from main's, is new, or is gone.
  A frame that differs only by antialiasing isn't counted. It reads "same
  as main, but for noise" and still shows its diff (`CHANNEL_NOISE`,
  `NOISE_TOTAL` and `NOISE_PIXELS` in `tests/storyboard/report/frames.ts`
  are the limits).
- **Main missing** is each flow main hasn't run, such as one new on this
  branch, or one whose run on main failed. It has nothing fair to compare
  with, so it isn't in Changed, and every one of its frames is there to
  look at.

`npm run storyboard:changed` prints both from the latest run, with the
path of each picture, for an agent to open one by one.

**Runs.** Each run has its own folder,
`test-results/storyboard/runs/<when>/`, with every picture its page shows,
so a page you have open is never changed by the next run.
`test-results/storyboard/index.html` opens the newest run's page. A run
narrowed by hand, to a section, `-g`, `--desktop` or `--phone`, starts from
the latest run's frames and replaces only the flows it runs, so the review
it adds to stays as it was. That makes the review the way to get a
screenshot while working (AGENTS.md, "Screenshots"):

```bash
npm run storyboard -- --no-main --no-open --paths public-pages -g '/donate$'
```

### The copy to approve

A page shows the person who writes the copy what's waiting for their
approval. It has each placeholder (AGENTS.md, "Never write final copy")
that this branch adds or changes since it left origin/main, committed or
not, with its file and line and the frames of the latest run that picture
it. After every storyboard review of a branch with placeholders, run
`npm run copy` and give that person the path of the page it writes,
`test-results/copy.html`.

Copy that no frame pictures is in italics there. It needs a flow, unless
it can't be reached, as an `aria-label` or a message shown only on an error
can't. The page says when the run is older than the branch's last commit,
as its frames may not show the copy as it is, and
`npm run copy -- --storyboard` runs the storyboard first. The header of
`scripts/copy.mjs` has the rest.

### The storyboard's progress

Every run of the storyboard, a review or a run without pictures, says how
far through its flows it is in `test-results/storyboard-progress.json`,
always at the same place in its checkout. The `Progress` type in
`tests/storyboard/report/progress.ts` says what each field holds. Anything
that shows a run's progress, such as a terminal's status line, reads this
file, not the run's output, which goes wherever whoever started it sent it.

A run is going while `ended` is false and the process `pid` is alive: one
that was killed never says it ended. A review that has to run main's flows
does that in main's own checkout, and that run writes to the same file,
with `side` "main", so one place says how far the review is and which half
it's on.

When a review of every flow, or of the flows it chose itself, ends, it
records how it went, and the commit and tree it pictured, in
`test-results/storyboard-review.json` (`recordReview` in
`scripts/storyboard.mjs`). The code a reader is looking at has had its
review if `tree` is that code's, uncommitted files and all. A run narrowed
by hand doesn't write it. The gate's status has the same `commit`, for its
flows ("The gate's status", below).

### Which flows a review runs

Given no selection of its own, `npm run storyboard` pictures only the
flows that the files this branch changes from main can reach, and those
new to the suite, so every review is as small as the change, whatever main
has merged since the last one. `--plan` says which flows a review would
picture and run, and why, and runs none. `--full` runs every flow
regardless.

Each flow records what it opened: every page, action, API route and
public file. A page reaches the files Next renders it with and everything
they import, and a flow reaches those and what its spec file imports. A
changed file reaches the flows whose reach has it. The map is
`scripts/storyboard-reach.mjs`, whose header and tests say how each kind of
file is placed.

Of the flows it pictures, the review runs those with nothing to carry:
never run here, failed last time, or reached by a file changed since they
last ran. It carries the rest from the latest run here, so a second review
of a branch runs only what the change since the first can reach.

A flow that main's own merges changed isn't pictured, unless this branch's
change reaches it too: nothing of it is this branch's to review. So a
rebase onto a newer main runs only what the branch's own change reaches,
on both sides.

The storyboard's own code keeps what a flow reaches to what it pictures,
and new flows do the same:

- A flow signs in straight to the page it's going to (`logIn` and
  `logInAsStaff` in `tests/storyboard/login-steps.ts`), so only the flows
  about the staff home open it.
- What flows share is in a file of steps for each area beside the specs
  (`login-steps.ts`, `letter-steps.ts`, `politician-steps.ts` and so on),
  so a spec imports only what it uses. A helper only one spec uses is in
  that spec.
- `fixtures.ts` and `frame.ts`, which every spec imports, import nothing
  of the site but small constants.

What the map can't know:

- **What isn't in the tree:** an environment file, or the machine's fonts
  and browser.
- **A record that's out of date.** What a flow opened is read from
  whichever run of it is found first, main's or the latest here. If a
  merge since changed which pages a flow opens, a review can leave that
  flow out until one records it again.
- **A file it can't place**, such as a file at the top of the repo that
  nothing imports, or data that no file names. It reaches no flow but the
  spot checks, and the review says which file, at its start and its end.
  Teach `scripts/storyboard-reach.mjs` what such a file reaches, on the
  branch, with a test.

**A gallery flow in part.** Each gallery group's flow has a frame for each
component. When a component's examples are beside it, in a
`Component.gallery.tsx`, a change that only that file reaches pictures
only that frame, and the review carries the rest of the group. A change to
the group's page, its layouts, the group's own file or a plain stylesheet
can change any frame, so every frame is pictured.
`tests/checks/gallery.test.ts` keeps what this depends on true.

**Spot checks.** A review that chooses its flows also runs a few that the
change doesn't reach, and compares each with main's frames of it. The two
should look the same. If one looks different, the map missed something in
the files changed, or a frame differs from run to run. The review then
says which flows, and runs every flow, on main too. Find what the map
missed and fix it. On the page each is marked "spot check", and the
summary at the top counts them.

A review that pictures far more flows than the change could alter is a
sign of how the code is laid out, not only of the map. When `npm run reach
-- --branch` shows a changed file reaching hundreds of flows through real
imports, ask why so much pulls it in. Often a module holds two concerns,
one that many pages need and one that few do, such as a feature's sorts
beside its search logic, or a page's words in a copy file the server
reads. Split them, so the next change to the narrow part reaches only its
own flows. Do it on the branch, even when the split itself reaches as many
flows this time: what it saves is every later review's. Where the split is
too big for the branch, log it in `investments/` (`investments/README.md`).
Don't move code just to dodge the review, though. Putting one definition
in two places, or reverting a real fix, to keep a file out of the diff
leaves the code worse.

`npm run reach` lists the site's files that reach the most flows, so a
change to one at the top reruns most of the storyboard, and narrowing what
imports it makes those reviews shorter. With `--branch` it lists the files
the branch changes, with `--doors <file>` the pages and routes by which
flows reach a file, and with `--path <from> <to>` the chain of imports
between two files, to see which import to cut (the header of
`scripts/reach.mjs`).

### Which flows CI runs

CI runs its flows without pictures, dealt between several jobs that run at
once (`scripts/ci-parts.mjs`), and the Storyboard check passes when all of
them have.

On main, after each merge, it runs every flow but the gallery's, which
picture each component for a review and check nothing of its pages that
every flow doesn't.

On a pull request, it runs the flows the change can reach, by the same map
as a review's, and the spot checks, run only to see that they still pass.
What each flow opened comes from main's CI run of every flow for the pull
request's base commit. With nothing kept for that commit, as when main's
CI for it hasn't finished, every flow runs.

So a flow the map misses breaks on main, after the merge, not on the pull
request. When a change might break flows it doesn't reach, run
`npm run test:storyboard` before pushing.

### Main's frames are main's own

Main's frames come from main's suite, run on main's build, in a checkout
of main's own, a git worktree in your temp folder
(`scripts/main-checkout.mjs`). Nothing of this branch's goes into them. So:

- A frame that differs from main's shows everything the branch changes:
  the site, and the flow's own steps too.
- A flow or a caption the branch renames no longer pairs with main's: it
  shows as one gone and one new.
- A flow the branch adds has no frames on main, and all of its are new.

**They're kept by tree.** The same tree gives the same pictures, whatever
branch or checkout it's in, so every flow a run finishes is kept under the
hash of the tree it ran (`scripts/storyboard-store.mjs`), in the main
checkout's `test-results/storyboard-frames/`, which every worktree shares.
The review looks there for main's tree first, and runs main only for the
flows not kept. So main runs a flow once for each commit of main, for
every branch and worktree off it that pictures the flow. A review keeps
this branch's frames there too, under its own tree, which is main's once
the branch has merged if nothing else merged in between.

Two switches are for when main's side needs another look:

- `--fresh-main` runs main again whatever is kept, and lists any carried
  flow that looks different run afresh, which is a change the map missed.
- `--this-suite-on-main` runs this branch's suite against main's build
  instead. It's for a branch that changes how frames are pictured
  (`frame.ts`, `playwright.config.ts`, Playwright's version), where every
  frame would otherwise differ from main's own. Nothing of it is kept, so
  main runs each time.

### Every flow stands alone

A flow passes on its own, and run twice, in any order, alongside the
others. What makes that so, and what a flow uses for it:

- **A database per flow.** The `flowDatabase` fixture
  (`tests/storyboard/fixtures.ts`) gives each flow a copy of a migrated
  template database with the test MPs, and the fixture build queries the
  copy for that flow's requests. So the staff pages that list what's
  happened are compared unmasked. Flows that need the fixture politicians
  import them with `importPoliticians()`
  (`tests/storyboard/politician-steps.ts`). Each checkout has its own
  databases and outboxes (`tests/checkout.mjs`), so worktrees can run the
  storyboard at the same time.
- **A fixed clock.** `FIXTURE_NOW` (`lib/server/fixtures/fixture-env.mjs`)
  is the moment the server's clock, the database's and every page's are
  fixed to, so nothing date-shaped is masked. The server uses `now()`
  (`lib/now.ts`), never `new Date()`. Every date in the fakes' canned
  answers is before that moment, except those meant to be to come, such as
  Luma's upcoming events (`tests/checks/fixture-dates.test.ts`).
- **Nothing random.** In a fixture build a shuffle goes the same way every
  time, a link's token is made from a seed, and an email's `Date` is the
  fixed clock's, so the home page's hero and the emails are compared too.
- **Unique identifiers.** A flow's staff login address includes its test ID
  (`staffEmail` in `tests/storyboard/login-steps.ts`), and each address it
  makes up for a supporter has a number no other flow uses (`madeUpAddress`
  in `tests/storyboard/fixtures.ts`), so two flows never share a letter or a
  link.
- **Something failing, on purpose.** Fixture data never fails by itself,
  so a flow that shows what happens when something does makes it fail:
  - an outside service down: `failService(flowDatabase, host, FAILING_DIR)`
    (`lib/server/fixtures/failing-services.ts`), from then on in that flow;
  - a page that throws: a table it reads renamed in the flow's own
    database, with `runSql`;
  - a save whose request never arrives: `page.route()` aborting the POST
    to the page's own address, where a Server Action is sent, and
    `page.unroute()` when the connection is back;
  - an error in the browser's own scripts: the fixture build's page that
    breaks (`/broken`).

**An organisation's own address** is asked for with `visitAs(page,
organisation)` (`tests/storyboard/organisation-steps.ts`): from then on the
build answers the page's requests as that address, as a visitor at
aitreaty.now gets, its staff pages at `/staff` among them. Without it, the
build's address serves every organisation's public pages and PauseAI UK's
staff pages.

**Staff pages** are reached through the fixture build's dev login
(`logInAsStaff` in `tests/storyboard/login-steps.ts`). Given a staff page,
it lands there, as a login asked for from that page does. Only the
`staff-login` section logs in as staff do, with the fixture build's Google.

### Rules for flows

- Every new interactive behaviour goes in a flow, existing or new, with a
  frame after each thing a person would see. A PR without it isn't done.
- Every flow is told: a title that names it, captions that say what each
  frame shows, and its story ("How a flow is told", above).
- Every email the site sends is pictured: the flow that sends it shows it
  with `emailFrame`, right after it's sent. A new email, or a change to
  one, isn't done until its frame is in a flow ("Email", above).
- Flows stay small: one thing a person does, about ten frames at most.
  Sections split past a dozen flows.
- Tag a flow `@phone` to run it on the phone in a run without pictures
  too, such as CI's. Tag it `@phone-only` if it only makes sense on the
  phone (the mobile nav), or `@desktop-only` if it only makes sense on the
  desktop. The review runs every other flow on both viewports.
- Before saying a change is done, run `npm run storyboard` and look at
  every changed frame on both viewports. Say what changed in the PR. An
  agent lists the changed frames with `npm run storyboard:changed` and
  opens each.
- A flaky flow, or a frame that differs between two runs of the same
  build, is fixed at once, never retried, skipped or masked ("Rules for new
  code", below). `retries` stays 0.
- No fixed waits. A flow waits for the thing it's waiting for: a wait long
  enough on a quiet machine is too short under a full review's load. The
  waits and steps a flow needs are in `tests/storyboard/settle.ts`, each
  with why it's needed in its comment, and Oxlint keeps what each stands
  in for out of the flows, naming the one to use.
- Every flow fails on an uncaught error, a console error from our own code,
  or a hydration message from React, on any page it opens: a page that
  hydrates differently from how the server rendered it looks fine in a
  picture. It fails, too, on a step that would make it flaky, such as a
  button pressed before React has taken it over. A flow that brings one
  about on purpose says so with `expectConsole()`.
- A step that ticks a box checks it wasn't ticked already: Playwright's
  `check()` does nothing to one that is, and sends nothing.
- Pages scroll at once in every flow but those of `scroll.spec.ts`, which
  test the smooth scroll the site gives visitors: where a smooth scroll
  comes to rest depends on timing, so a frame after one would differ from
  run to run.
- No stored baselines, and no gate on pixels. Main is the reference.

### What the storyboard covers

Every page is loaded:

- `public-pages.spec.ts` opens each public route in `tests/routes.ts` (one
  example per dynamic route). It leaves out a campaign's write and preview
  pages, which show nothing without a postcode and a letter and are
  pictured by the `campaigns` flows instead. It also leaves out the
  component gallery's pages, which `gallery.spec.ts` pictures.
- `staff-login.spec.ts` checks every staff page turns a visitor without a
  session away.
- `permissions.spec.ts` loads each staff page logged in as a new account,
  which opens Press and Asks.

The flows below drive the rest. `tests/storyboard/coverage.test.ts` fails
if a spec file or a route handler (`route.ts`) is missing from this list.
So a new one is placed here on purpose, on a line of its own. A section's
line says what the section covers, in a sentence or two, not each of its
flows: those are the tests in its spec file, each told by its title and
story. A route handler's line names the flow that drives it, or says why
nothing does.

- `public-pages.spec.ts`: Every public route: 200, one `<h1>`, no console errors or hydration warnings, fixture text where a page shows data. One flow checks every public page's same-site links, read from the HTML the server sends. The header's Groups menu, opened on a desktop. AI Treaty Now's 404, for an address it hasn't got, and its site at its own address: the march as its home page, with no cookie banner, and a page of PauseAI UK's its 404.
- `treaty-march.spec.ts`: The March for an AI Treaty's form, at AI Treaty Now's own address: a sign-up, with a ZIP code and the box for texts ticked, kept and seen by its staff in their Supporters, on a list and a page without the parts it hasn't got; and an admin running the import of postal codes, after which the form refuses a ZIP code that isn't one.
- `organisations.spec.ts`: A second organisation's staff pages, AI Treaty Now's, at its own address: its accent and logo, the parts, jobs and permission ticks it has, its audit log without PauseAI UK's entries, a part it hasn't as a 404, and its sidebar folded to its mark; its supporters apart from PauseAI UK's, the same person a supporter of each; a supporter's state, by the State filter and on a map of the US; and its events, each in its own time zone.
- `campaigns.spec.ts`: Email your MP, end to end: the postcode, the letter in its editor, the preview, the sent page and the letter the MP gets; a broadcast's link to write to your MP (`/write/[token]/[slug]`); the draft kept through Edit, back and reload; a refused letter, a name too long for the letter's From line, and the pages opened out of order; each campaign, in the nav, in search and in the sitemap; the old `/campaigns-v2` links redirecting; and the special test MPs.
- `briefings.spec.ts`: The briefings: the Campaigns menu's link to them, the index of cards, a briefing on its sheet with its calendar, budget and signatories charts, a source from its mark, and back; a briefing's diagrams, which scroll sideways on a phone, its table of what each text covers and a story set apart; a narrow diagram beside a story, which fits a phone, and a list in two columns.
- `replies.spec.ts`: Letters through the letters inbox, with every email pictured, both ways, and the letter's history after each: the letter and the supporter's copy; replies relayed both ways, attachments too; automatic replies, and a loop of them stopped; mail from a stranger or a forger, not relayed; the MP's address bouncing, and the supporter's; a letter over the daily limit; a letter shown as only its changes; a reply to an old letter, through Postmark; and erasing a supporter whose kept mail can't be cleared.
- `home-events.spec.ts`: The home page's events: in person near a postcode or the device's location, or only online; a postcode not found, and nothing near; a local group's events; and the address bar saying which events are shown.
- `waiting-room.spec.ts`: The WhatsApp waiting room: asking to join at `/whatsapp`, past the spam check; the chat with our number, let in by the check, held then let in by staff, asked why after only a postcode, held and asked by staff (gone quiet) then let in by the check, a question after joining answered and its chat saying who sent ours, an answer followed from the audit log to the message, a reply written after the button's message let in, and an advert dismissed; a message that answers nothing, a chat among those to check with no Approve or Reject, answered, then among the other messages; the email to whoever deals with the waiting room when someone first waits, and the count beside Waiting room; and setting the community's link.
- `march-signup.spec.ts`: The march sign-up: the next march's page, and the page of a march that's over; how many have registered; registering, Luma failing, and an email or a phone number the server won't take; the share card; and the events sent to GA.
- `conference-signups.spec.ts`: Signing up for PauseCon UK 2027: its page and its form, for one day, for the panel alone and with a bed asked for; a day Luma doesn't take; signing up twice with one email; a bed refused to someone under 18; a form sent empty; and the sign-ups on the conference's staff page.
- `staff-login.spec.ts`: Logging in to the staff pages, and your own account: logging in with Google and with the dev login; a Google account outside pauseai.uk; the staff home after a first login; an account added and removed by an admin; every staff page turning a visitor without a session away; your Gmail connected and disconnected; and logging out.
- `staff-navigation.spec.ts`: The dashboard, and getting around the staff pages: the sidebar and its folded rail; what shows while a sort, a search or a page loads; the dashboard's tabs and tiles; a politician's page, and the list sorted; setting a status that shows on `/campaigns`; and the "new" tag.
- `imports.spec.ts`: The imports staff run and watch: the Scheduled jobs page and each job's own, with its log; a politician import held, then discarded or applied; the Luma and CiviCRM imports; the Gmail reading, a Gmail that Google disconnects and the letters inbox's own page; an import failing or with problems, with the admins emailed once; and mail in policy@ that matched nothing.
- `staff-campaigns.spec.ts`: Campaigns, asks and sent emails: the campaigns list and a campaign's page; MPs' replies waiting for staff; a campaign's letter edited, with parts for some politicians, and published; a campaign made, renamed and deleted by staff; the asks list and an ask's page; a mailing's list and page; and Sent emails.
- `letters.spec.ts`: Letters and their bounces: Correspondence and its download; the letters list and its filters; written and automatic replies; a letter's page, with the MP's answer set from it; and a bounce emailing staff and blocking the address, then unblocked.
- `politicians.spec.ts`: The politicians from each body's list: a politician's page, with markers, notes, answers, correspondence and emails; the list filtered, searched, sorted and paged; asks added and answered; an email or a salutation changed, with why; ControlAI's statement and the EDM's signers imported; one-off threads; and a politician's own Gmail added to their aliases.
- `mailings.spec.ts`: Mailings to politicians, the old ones and those written on the site: the mailings and one mailing's page; a new mailing written, with parts only for some, previewed and sent as a test; who it's for chosen on the politicians list, by filter, ticks or pasted names; scheduling; sending, stopped part-way and finished; bounces; replies to check and to answer; a mailing copied; and what a colleague did meanwhile.
- `broadcasts.spec.ts`: Broadcasts to supporters: an email or a WhatsApp text written, previewed, sent as a test and scheduled; who it goes to, by consent, list and filter; event messages, sent once or rolling; parts and variants only for some readers; WhatsApp's templates, with their approval, quality, pauses and limits, by its webhook; a text's map, picture and buttons; sending by the job, by Gmail, Postmark and WhatsApp, with daily limits, delays and stops; replies, reactions and opt-outs, and answering them; and what a colleague, or WhatsApp, did meanwhile.
- `email-settings.spec.ts`: The contact preferences page: asking for a link past Turnstile; changing what you get; Stop everything, and Restart; an email's unsubscribe link, fresh, used and old; a link that's run out; the opt-outs only PauseAI Global can lift; an address whose emails bounced; and a change that doesn't save.
- `events.spec.ts`: Events and their owners: the Luma import giving events their owners, by the rules and by tag, with the emails to owners; the events page's Future and Past tabs; an owner chosen from Edit; an event's page, with its guests and custom questions; hosts, for staff who see supporters; and the lists by owner and by tag.
- `conference-decisions.spec.ts`: PauseCon decisions: the people waiting for a place or a bed, with the email to staff and the sidebar's count; panel places approved and declined; a bed approved, its email and the accommodation form; and a bed declined.
- `conferences.spec.ts`: Conferences: a conference set up and edited, its page with everyone signed up, and the button making an event message to everyone going.
- `press.spec.ts`: The press survey and the staff Press page: a night's search of the fake Google News; a find added to `/press`, edited, removed and added back; a piece staff found themselves; and a night with Anthropic's API down.
- `audit-log.spec.ts`: The audit log's filters: by who and by how recent; chips added, turned round and left out; several values chosen; its search, saved, and its download; and what staff without `supporters` see.
- `saved-filters.spec.ts`: Saved filters on the staff lists: saving, loading, editing, renaming and deleting one; who can see them; loading one while choosing for a mailing or a broadcast; and a filter a colleague deletes meanwhile.
- `supporters.spec.ts`: The supporter pages: the list after the Luma import, searched, filtered and sorted, by event, MP and consent; a supporter's page, with notes, opt-outs, sign-ups and letters; members from CiviCRM, and what it says of them; a supporter merged into another; holds lifted in Blocked addresses; erasing a supporter; and what a colleague did meanwhile.
- `signup-uploads.spec.ts`: Import sign-ups: files written different ways, linked to an event or not; rows held back, then fixed and uploaded again; files it refuses; what changes before importing; Past imports; a local WhatsApp group's members; and someone with "No bulk emails" or "Do not email".
- `errors.spec.ts`: What goes wrong outside an import: a staff page that throws, a page breaking in someone's browser (the fixture build's `/broken`) and the spam check down, each with its email and the error's page; a staff page that throws at AI Treaty Now, emailed to its own staff and on its Errors alone; and an error marked done, then happening again.
- `permissions.spec.ts`: What staff can open: a new account, with the dashboard, Your account, Press and Asks open, as HTML and as their RSC payload, holding no supporter's name or email, and every other staff page saying they can't open it (the leak check); a supporter's letter kept out of what staff without Supporters see; a button that needs another part; and logging out of every browser, your own or a colleague's.
- `deals-with.spec.ts`: What you're notified about: on your own page, choosing All for a part of the site, and not to be emailed about another; the last one on All for a part refused when they leave it; and an admin choosing for a colleague.
- `collateral.spec.ts`: The collateral maker, one flow per studio: a single image from a calendar event, a campaign pack, a gallery; each to its downloads.
- `consent.spec.ts`: The cookie banner on a first visit, nothing of Google's loaded before Accept, the choice remembered across pages, Google's cookies cleared on Decline, never on the tools.
- `mobile-nav.spec.ts`: The burger menu on a phone: open, close, dropdowns, navigating, scroll lock released.
- `onboarding-embed.spec.ts`: The home page's signup iframe: shows after slow hydration, ignores other origins.
- `scroll.spec.ts`: Anchor links, deep links, the back button, keyboard focus, reduced motion, the footer's cookie link, the embed not scrolling the page.
- `fonts.spec.ts`: The people page in the stand-in font before Inter arrives, as long as in Inter, in a Chrome whose letters are as wide as a phone's.
- `gallery.spec.ts`: The component gallery ("The component gallery", below): its index and a flow per group, a frame of each component's section, each checked for noindex. CI leaves it out ("Which flows CI runs", above).
- `redirects.spec.ts`: Every redirect in `next.config.ts`, over HTTP, and that each destination resolves.
- `storyboard-checks.spec.ts`: The storyboard's own checks in the browser, each set off on purpose: a menu's group opened without `openGroup`, and a button pressed before React took it over.
- `/api/email-your-mp/lookup`: `campaigns`: the postcode form (`lookUpTestMp` in `tests/storyboard/letter-steps.ts`).
- `/api/email-your-mp/letters`: `campaigns`: sending the letter (`sendLetter`).
- `/api/events/place`: `home-events`: events near a postcode.
- `/api/whatsapp/waiting-room`: `waiting-room`: the link to a chat with our number, past the spam check. Vitest-tested beside it, closed and refused.
- `/api/march/register`:
  - `march-signup`: registering, Luma failing, and an email the server won't take.
  - `supporters`: a sign-up kept, on the supporter's page.
- `/ai-treaty-now/register`, AI Treaty Now's `/register`: `treaty-march`: signing up for the March for an AI Treaty, and a ZIP code it won't take. Vitest-tested beside it, refused by the spam check and with a bot's hidden field filled in.
- `/api/pausecon-uk-2027/sign-up`: `conference-signups`: signing up, a day Luma doesn't take, an email that has signed up already, and answers missing. Vitest-tested beside it, refused by the spam check and before the conference is set up.
- `/api/pausecon-uk-2027/nights`: `conference-decisions`: sending the accommodation form, and sending it again. Vitest-tested beside it, with answers it can't take and a link that's no one's.
- `/api/march/signups`: `march-signup`: the count asked for again when the page comes back into view. Vitest-tested beside it.
- `/ai-treaty-now/signups`, AI Treaty Now's `/signups`: `treaty-march`: the count asked for again when the page comes back into view. Vitest-tested beside it.
- `/api/unsubscribe/[token]`: a mail app's one-click Unsubscribe, which a person never sees, so no flow drives it; Vitest-tested with the page's actions (`app/(sites)/pauseai-uk/(site)/contact-preferences/actions.test.ts`).
- `/api/postmark/bounce`, `/api/postmark/inbound`, Postmark's webhooks. Replies to the letters that the letters inbox sends, and their bounces, come through `read-gmail`, below.
  - `campaigns`: both routes turn away a post without Postmark's credentials, and a bounce for an email that isn't a letter changes nothing.
  - `letters`, `mailings` and `permissions`: Postmark's bounce payloads, for a letter, a mailing's letters and an email we can't place.
  - `replies`: a reply to an old letter's own address.
- `/api/signatories`: `staff-navigation`: setting a status, then reading the public list.
- `/robots.txt`, `/ai-treaty-now/robots.txt`, `/ai-treaty-now/sitemap.xml`: each site's `/robots.txt`, and AI Treaty Now's `/sitemap.xml`, which the proxy serves from its folder at its address. A crawler reads them, not a person, so no flow drives them; Vitest-tested beside them.
- `/blog/feed.xml`, `/campaigns/briefings/feed.xml`: `public-pages`: each feed, its type and entries, and its link in the head of its section's index and a post's page.
- `/api/cron/<job>`, each scheduled job's run, a route for each (`jobRoute()` in `lib/jobs/job-route.server.ts`), Vitest-tested beside them for every job:
  - `/api/cron/import-parliament`, `/api/cron/import-scottish-parliament`, `/api/cron/import-senedd`, `/api/cron/import-ni-assembly`: `importPoliticians()` in `tests/storyboard/politician-steps.ts`, at the start of the staff flows that need politicians, which then gives them their Airtable records' details; `imports` runs Parliament's again to hold it.
  - `/api/cron/import-controlai`, `/api/cron/import-controlai-statement`, `/api/cron/import-edm`: Not driven. The `staff-navigation` and `politicians` sections run them through their buttons.
  - `/api/cron/import-postal-codes`: Not driven. The `treaty-march` section runs it through its button.
  - `/api/cron/tidy-logs`: Not driven: nothing a person sees changes but its run on its own page.
  - `/api/cron/send-mailings`:
    - `mailings`: a mailing scheduled from your Gmail, then started and sent by the job.
    - `replies`: `runQueue()` in `tests/storyboard/letters-inbox-steps.ts` runs it, for the letters the letters inbox has queued.
  - `/api/cron/read-gmail`:
    - `replies` and `letters`: `readInbox()` in `tests/storyboard/letters-inbox-steps.ts` runs it, after a flow puts a reply or a bounce in the letters inbox.
    - `imports`: the read that finds Google has disconnected a Gmail. The Gmail page's button runs the same `readGmail()`.
    - `mailings`: not through the route. A staff member's fixture Gmail has no messages to read, so the flow adds the reply that the read would keep.
  - `/api/cron/import-press`: `press`: `surveyNight()` in `tests/storyboard/press.spec.ts`, before the flows that need finds; the first flow runs it from its page.
  - `/api/cron/import-luma`: `supporters`: `importLuma()` in `tests/storyboard/supporter-steps.ts` fills a flow's database from the fixture calendar; the `imports` page runs it too.
  - `/api/cron/import-civicrm`: `supporters`, `broadcasts` and others: `importCivicrm()` in `tests/storyboard/supporter-steps.ts` fills a flow's database with the fixture CiviCRM's contacts.
- `/api/backup/messages`: Not driven: it's for the backup's container, and shows nothing. Vitest-tested.
- `/api/csp-report`: Not driven: a browser posts to it only on a CSP violation. Vitest-tested.
- `/api/health` and `/api/health/[kind]/[group]`: Not driven: they answer the outside monitors, and show no page. Vitest-tested.
- `/api/browser-error`: `errors`: a page breaking in someone's browser, which the error page posts, and a button's click throwing, which the listener does.
- `/api/whatsapp`: `broadcasts`: WhatsApp's webhook, signed as Meta signs it (`postWhatsAppWebhook` in `tests/whatsapp-webhooks.ts`): a template approved and rejected, a text delivered and read, a reply, a reaction made and taken back, a photo, our answer delivered, read and failed, and Stop pressed. Its check of the callback URL is Vitest-tested.
- `/api/text-pictures/[id]`: `broadcasts`: a text's picture, which the writer's preview shows and WhatsApp fetches as each text goes. Vitest-tested.
- `/staff/supporters/broadcasts/map-tiles/[zoom]/[x]/[y]`: `broadcasts`: a square of OpenStreetMap's map for a text's place, fetched for staff. The storyboard draws a map instead, as it can't reach OpenStreetMap; the route is Vitest-tested.
- `/api/luma/webhook`: `supporters`: Luma's unsubscribe and subscribe webhooks for a supporter, signed as Luma signs them (`postLumaWebhook` in `supporters.spec.ts`), and the redelivery that changes nothing.
- `/staff/api/google/start`, `/staff/api/google/callback`: `staff-login`: logging in with the fixture build's Google (`logInWithGoogle` in `staff-login.spec.ts`).
- `/staff/api/google/handoff`: Not driven: only a deploy preview uses it, with a login the live site signed. Vitest-tested.
- `/staff/api/local-login`: Not driven: only a local build without fixtures has it, and the storyboard's is a fixture build. Vitest-tested.
- `/staff/api/logout`: `staff-login`: logging out, and the request without a session.
- `/staff/api/gmail/connect`, `/staff/api/gmail/callback`:
  - `staff-login`: your Gmail connected from your own page.
  - `mailings`: the same, reached by the link in a mailing's Sent from.
- `/staff/api/dev-contact-preferences`: `supporters`: their contact preferences, from their page, a fixture build's link per address; its links to an email's unsubscribe page, per topic and for an old email, go to the page as `email-settings` pictures it.
- `/staff/api/dev-nights`: no flow, as it's a fixture build's shortcut to the nights form that `conference-decisions` reaches by the emailed link. Vitest-tested beside it, in a fixture build and outside one.
- `/staff/api/dev-login`: `staff-login`: the dev login, a fixture build's one-click sign-in as a seeded account. Every other section logs in with it (`logInAsStaff` in `tests/storyboard/login-steps.ts`).
- `/staff/politicians/mailings/[id]/files/[file]`: Not driven: the mailings flows' files are drawn from it, but no flow opens one. Vitest-tested.
- `/staff/supporters/broadcasts/[id]/files/[file]`: Not driven, as the broadcasts flows attach no files. It's the twin of the mailings' route, and is Vitest-tested.
- `/staff/politicians/people/download`, `/staff/supporters/people/download`, `/staff/politicians/addresses-to-fix/download`, `/staff/supporters/blocked-addresses/download`, `/staff/admin/audit-log/download`, `/staff/politicians/correspondence/download`, `/staff/outreach/conferences/[id]/download`, the lists' downloads. Each route is Vitest-tested beside it.
  - `politicians`: the list of 250 opens its Download menu and downloads the CSV, every page of it.
  - `supporters`: the supporters as vCards, which the audit log records.
  - `audit-log` and `permissions`: the audit log's download. It holds what the search found.
  - The two downloads of blocked addresses aren't driven.

**Not compared:** the live site. A diff of the public pages against
pauseai.uk would fail on every run, as live data changes under it (events,
news, caches, the clock). Bugs only real data shows, and configuration drift on
Netlify, aren't caught here; check previews by hand.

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
  wherever it's used ("A gallery flow in part", above).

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
- **The storyboard** gives each flow a copy of a template database ("Every
  flow stands alone", above).
- **A query the tests run is priced**, and the test fails if the planner
  prices it over the threshold at which CI's Postgres compiles a query
  before running it, which can take seconds there (`tests/query-costs.ts`;
  `docs/code-structure.md`, "How fast a query has to be").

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
  (`docs/code-structure.md`, "Naming and data").
- A new page needs nothing extra: the route list picks it up. A new dynamic
  route (`[slug]`) needs an example in `tests/routes.ts`.
- Run `npm run storyboard` on any PR, and look over every changed frame on
  both viewports ("Rules for flows", above).

The checks in `tests/checks/` hold the rest, and each says what it's for
in its opening comment. The ones a new piece of code meets most:

| Rule                                                                                                                                       | Check                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| A page has no branches                                                                                                                     | `thin-pages.test.ts`                                                      |
| The site's header and footer are drawn only by `SiteFrame`                                                                                 | `site-frame.test.ts`                                                      |
| A caught error is rethrown or reported with `problem()`, and every job runs as a run of the import log (`docs/code-structure.md`, "Rules") | `caught-errors.test.ts`, `problem-reporting.test.ts`, `cron-runs.test.ts` |
| A module's name says where it runs (`docs/code-structure.md`, "Where code runs")                                                           | `runs-where.test.ts`                                                      |
| A staff page, route handler or Server Action calls `requireStaff()` first, each exported action for itself                                 | `staff-auth.test.ts`                                                      |
| A staff component sets no width of its own (`docs/style-guide.md`, "Staff pages")                                                          | `staff-widths.test.ts`                                                    |
| A staff page says which kind of page it is, and where it is under the navigation (`docs/style-guide.md`, "Kinds of page")                  | `staff-page-kinds.test.ts`                                                |
| A dynamic route has an example                                                                                                             | `tests/routes.test.ts`                                                    |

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

The ones used most while working. `package.json` has the rest, and
`scripts/README.md` says what each script does.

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
that `node_modules` is what the lockfile says. If one fails, the gate
stops: the slow part would only wait on the same mistake. `--fast` stops
after them anyway.

**What CI runs** goes in lanes at once, as CI's jobs do. Its storyboard is
the review, of the flows a change can reach ("Which flows a review runs",
above), so it counts for the review too, and finds nothing to run if one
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
same readers as the storyboard's progress ("The storyboard's progress",
above). Each step is `waiting`, `running`, `passed`, `failed` or `skipped`,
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

A Vitest test file that never finishes stops the run itself, failing it
and naming the file (`tests/hung-files.mts`). A test's own limit can't
fire once its page is stuck, as when a component whose effect sets state
every time it runs renders for ever. Run the named file on its own to find
the test.

A storyboard run that was stopped can leave its fixture server
(`next-server`) on the checkout's port, taking connections without
answering. The next run stops it ("The server and its port", above).

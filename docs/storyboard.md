# Storyboard

How the storyboard works: how a flow is told, running it and its review,
which flows a review and CI run, and the rules for writing a flow. Read it
before adding or changing a flow, or reviewing a change's frames. The
rest of the testing is in `docs/testing.md`.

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
  flow (`docs/staff-pages.md`, "Lists").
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
flows (`docs/testing.md`, "The gate's status").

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
`scripts/reach.mjs`). `--without <file> <from>:<to> …` says how many flows
would still reach the file with those imports gone, before a split is
made: a flow that reaches it another way still counts, so a split that
looks right can save nothing.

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

**An organisation's own address** on the build is `addressOf(organisation)`
(`tests/storyboard/fixtures.ts`): a flow goes there as a visitor goes to
marchtofreeze.ai, and gets that organisation's site, its staff pages at
`/staff` among them. Nothing but the address says whose pages they are,
and each address keeps its own cookies, so a flow follows a link from an
email as it was sent, address and all, never by its path alone. Once a
flow has passed, every link to the build in each email it had the build
send is checked to go to the address of the organisation the email is
from (`tests/storyboard/emailed-links.ts`), so a flow that only pictures
an email fails on a link to the wrong site too. The build's own address,
`BASE`, serves every organisation's public pages and PauseAI UK's staff
pages. The addresses are loopback ones, `127.0.0.2` for
the second organisation, which Linux answers at with nothing set up; a Mac
needs each added once (`sudo ifconfig lo0 alias 127.0.0.2`).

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
  one, isn't done until its frame is in a flow (`docs/testing.md`, "Email").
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
  build, is fixed at once, never retried, skipped or masked (`docs/testing.md`, "Rules
  for new code"). `retries` stays 0.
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

- `public-pages.spec.ts`: Every public route: 200, one `<h1>`, no console errors or hydration warnings, fixture text where a page shows data. One flow checks every public page's same-site links, read from the HTML the server sends. The header's Groups menu, opened on a desktop. March to Freeze AI's 404, for an address it hasn't got, and its site at its own address: the march as its home page, with no cookie banner, and a page of PauseAI UK's its 404.
- `freeze-march.spec.ts`: March to Freeze AI's QR code generator, its page's film, which plays by itself while it's on screen, and the March to Freeze AI's form, at its own address: a sign-up, with no ZIP code, which it needn't have, and the box for texts ticked, kept and seen by its staff in their Supporters, on a list and a page without the parts it hasn't got; the choice of where to march at the top of its page, which goes down to the form with that lozenge chosen, with a sign-up for London's march kept as PauseAI UK's and seen by its staff, and not by March to Freeze AI's; somewhere else, in the US, kept by March to Freeze AI, whose staff see her as wanting a march nearby and filter the list to those who do, and in the UK, picked from the country field's list, kept by PauseAI UK; a march moved and renamed on Luma, with its new name and date reaching the form and PauseAI UK's own page for it; and an admin running the import of postal codes, after which the form, on somewhere else in the US, refuses a ZIP code that isn't one.
- `alliance-emails.spec.ts`: March to Freeze AI's emails, at its own address: its Postmark server on its Keys page, named, with the parts of its setup still to do and the webhook address to give it; an email to its Updates, by email alone, from its own name and address, with its postal address at the foot, in its Sent emails; its contact preferences page, from that email's unsubscribe link, with its Updates alone; the link to that page it emails someone who asks there, followed to its own address; and its Blocked addresses, with an address its email bounced off.
- `organisations.spec.ts`: A second organisation's staff pages, March to Freeze AI's, at its own address: its accent and logo, the parts, jobs and permission ticks it has, its audit log without PauseAI UK's entries, a part it hasn't as a 404, and its sidebar folded to its mark; its supporters apart from PauseAI UK's, the same person a supporter of each; a supporter's state, by the State filter and on a map of the US; and its events, each in its own time zone.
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
- `errors.spec.ts`: What goes wrong outside an import: a staff page that throws, a page breaking in someone's browser (the fixture build's `/broken`) and the spam check down, each with its email and the error's page; a staff page that throws at March to Freeze AI, emailed to its own staff and on its Errors alone; and an error marked done, then happening again.
- `permissions.spec.ts`: What staff can open: a new account, with the dashboard, Your account, Press and Asks open, as HTML and as their RSC payload, holding no supporter's name or email, and every other staff page saying they can't open it (the leak check); a supporter's letter kept out of what staff without Supporters see; a button that needs another part; and logging out of every browser, your own or a colleague's.
- `deals-with.spec.ts`: What you're notified about: on your own page, choosing All for a part of the site, and not to be emailed about another; the last one on All for a part refused when they leave it; and an admin choosing for a colleague.
- `collateral.spec.ts`: The collateral maker, one flow per studio: a single image from a calendar event, a campaign pack, a gallery; each to its downloads.
- `consent.spec.ts`: The cookie banner on a first visit, nothing of Google's loaded before Accept, the choice remembered across pages, Google's cookies cleared on Decline, never on the tools.
- `mobile-nav.spec.ts`: The burger menu on a phone: open, close, dropdowns, navigating, scroll lock released.
- `onboarding-embed.spec.ts`: The home page's signup iframe: shows after slow hydration, ignores other origins.
- `scroll.spec.ts`: Anchor links, deep links, the back button, keyboard focus, reduced motion, the footer's cookie link, the embed not scrolling the page.
- `fonts.spec.ts`: The people page in the stand-in font before Inter arrives, as long as in Inter, in a Chrome whose letters are as wide as a phone's.
- `gallery.spec.ts`: The component gallery (`docs/testing.md`, "The component gallery"): its index and a flow per group, a frame of each component's section, each checked for noindex. CI leaves it out ("Which flows CI runs", above).
- `redirects.spec.ts`: Every redirect in `next.config.ts`, over HTTP, and that each destination resolves.
- `storyboard-checks.spec.ts`: The storyboard's own checks in the browser, each set off on purpose: a menu's group opened without `openGroup`, and a button pressed before React took it over.
- `/api/email-your-mp/lookup`: `campaigns`: the postcode form (`lookUpTestMp` in `tests/storyboard/letter-steps.ts`).
- `/api/email-your-mp/letters`: `campaigns`: sending the letter (`sendLetter`).
- `/api/events/place`: `home-events`: events near a postcode.
- `/api/whatsapp/waiting-room`: `waiting-room`: the link to a chat with our number, past the spam check. Vitest-tested beside it, closed and refused.
- `/api/march/register`:
  - `march-signup`: registering, Luma failing, and an email the server won't take.
  - `supporters`: a sign-up kept, on the supporter's page.
- `/safeai-us/register`, March to Freeze AI's `/register`: `freeze-march`: signing up for the March to Freeze AI. Vitest-tested beside it, refused by the spam check and with a bot's hidden field filled in.
- `/safeai-us/register/[signup]`, March to Freeze AI's `/register/london` and the like: `freeze-march`: signing up for London's march, and somewhere else in the US, with a ZIP code it won't take, in the UK, and in another country, with a city. Vitest-tested beside it, without a city of the list's, refused by the spam check, with a bot's hidden field filled in, and at a path that's no sign-up's.
- `/api/pausecon-uk-2027/sign-up`: `conference-signups`: signing up, a day Luma doesn't take, an email that has signed up already, and answers missing. Vitest-tested beside it, refused by the spam check and before the conference is set up.
- `/api/pausecon-uk-2027/nights`: `conference-decisions`: sending the accommodation form, and sending it again. Vitest-tested beside it, with answers it can't take and a link that's no one's.
- `/api/march/signups`: `march-signup`: the count asked for again when the page comes back into view. Vitest-tested beside it.
- `/safeai-us/signups`, March to Freeze AI's `/signups`: `freeze-march`: the count asked for again when the page comes back into view. Vitest-tested beside it.
- `/safeai-us/cities`, March to Freeze AI's `/cities`: `freeze-march`: Germany's cities that match what someone types, somewhere else in another country. Vitest-tested beside it.
- `/api/unsubscribe/[token]`: a mail app's one-click Unsubscribe, which a person never sees, so no flow drives it; Vitest-tested with the page's actions (`app/(sites)/_components/contact-preferences/actions.test.ts`).
- `/api/postmark/bounce`, `/api/postmark/inbound`, Postmark's webhooks. Replies to the letters that the letters inbox sends, and their bounces, come through `read-gmail`, below.
  - `campaigns`: both routes turn away a post without Postmark's credentials, and a bounce for an email that isn't a letter changes nothing.
  - `letters`, `mailings` and `permissions`: Postmark's bounce payloads, for a letter, a mailing's letters and an email we can't place.
  - `replies`: a reply to an old letter's own address.
- `/api/signatories`: `staff-navigation`: setting a status, then reading the public list.
- `/robots.txt`, `/safeai-us/robots.txt`, `/safeai-us/sitemap.xml`: each site's `/robots.txt`, and March to Freeze AI's `/sitemap.xml`, which the proxy serves from its folder at its address. A crawler reads them, not a person, so no flow drives them; Vitest-tested beside them.
- `/blog/feed.xml`, `/campaigns/briefings/feed.xml`: `public-pages`: each feed, its type and entries, and its link in the head of its section's index and a post's page.
- `/api/cron/<job>`, each scheduled job's run, a route for each (`jobRoute()` in `lib/jobs/job-route.server.ts`), Vitest-tested beside them for every job:
  - `/api/cron/import-parliament`, `/api/cron/import-scottish-parliament`, `/api/cron/import-senedd`, `/api/cron/import-ni-assembly`: `importPoliticians()` in `tests/storyboard/politician-steps.ts`, at the start of the staff flows that need politicians, which then gives them their Airtable records' details; `imports` runs Parliament's again to hold it.
  - `/api/cron/import-controlai`, `/api/cron/import-controlai-statement`, `/api/cron/import-edm`: Not driven. The `staff-navigation` and `politicians` sections run them through their buttons.
  - `/api/cron/import-postal-codes`: Not driven. The `freeze-march` section runs it through its button.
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

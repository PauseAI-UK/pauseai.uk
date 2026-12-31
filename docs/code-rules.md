# Code rules

The rules for writing code: imports, pages, components, errors, server
code, organisations, naming and kinds of a thing, then comments. Each
section is for whoever is about to write that kind of code, so read the
one you need. Where code goes is in `docs/code-structure.md`, the
database's rules in `docs/database.md`, and how styles are written in
`docs/style-guide.md` ("Styling").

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
- **A staff feature imports only the features it's listed with** (`FEATURES`
  in `oxlint.config.mts`; `docs/code-structure.md`, "Which feature uses
  which"), and what every feature stands on.
- **What every feature stands on imports no feature's code**, only its types
  (`belowFeaturesLayer` in `oxlint.config.mts`; `docs/code-structure.md`,
  "What every feature stands on"). `tests/checks/feature-imports.test.ts`
  tests both rules.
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
  `stripsOnRecord()` (`lib/notifications/records.server.ts`). Leaving out a kind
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
  error needs no catch to be noticed (`docs/concepts/staff-and-jobs.md`,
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
  - **A binding reads only fields its shape describes.** `json()` takes
    the answer's shape, in zod: the fields the site reads, each with what
    it can be. A service that renames a field, or sends a number where
    text was, has failed as one that answers 500 has, and the failure
    names the field (`luma.json(res, EVENTS)`: "event.start_at: expected
    string, received undefined"), never the value there. Its kind is
    `unreadable`, as a body that isn't JSON is, rather than `refused`:
    the service said yes, and our code has to change. What a service
    sends to our webhooks is read the same way (`shapes` in
    `lib/server/webhook-route.server.ts`), and what isn't JSON, such as
    the Senedd's XML, by code that throws where it can't find what it
    reads.
    - Describe only what's read, as a field nobody reads can go without
      harm.
    - Take what a field can be from the service's own docs. One it can
      leave out is `optional()` or `nullish()` with a comment saying when
      it does (`tests/checks/answer-shapes.test.ts`). Never make one
      optional to quiet a failure.
    - A service's own set of codes, such as a guest's status, is
      `z.string()` where the code has an answer for one it doesn't know.
    - Oxlint refuses the ways round it in a binding: `res.json()`,
      `JSON.parse()` and `as` (`ANSWER_RULES` in `oxlint.config.mts`), and
      anywhere, `z.any()` and `z.custom()`.
  - **A binding asks again after a failure that passes by itself.** Each
    kind of failure says whether it does (`FAILURE_KINDS`): no answer, too
    many requests and the service's own error (500 and up) do; a key
    refused, something not there and any other refusal don't. `ask()`
    asks again after 1, 2, 4 and 8 seconds, or as long as the service
    says, but never past the deadline of the work it's part of: a job's
    call sets one (`within()`, `lib/server/outside-services/deadlines.server.ts`),
    and anything else, such as a page someone is waiting on, has a few
    seconds. No binding has a retry of its own.
  - **A request that sends something says what happens if it's sent
    twice** (`Repeat`), or it doesn't compile, as asking again after no
    answer can send it twice: `reads` for one that only reads though it
    isn't a GET, such as a Wikidata query; `same-result` for one done once
    however often it's sent, such as a label added in Gmail; `once` for one
    done twice, such as an email, which is asked again only after "too
    many requests", when the service did nothing. A GET is a read.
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
  each send (`docs/concepts/letters.md`, "Email"). The site's code calls it
  as `send()` (`lib/email/sending.server.ts`). Oxlint lets nothing else
  import Postmark's and Gmail's sending.
- **Reading email** is all in `lib/email-parsing/`. A message is read from
  its HTML when it has any, as that's what its writer and reader saw.
- **Never jsdom.** Netlify runs the server on AWS Lambda, whose Node refuses
  `require()` of an ES module ([AWS's
  docs](https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html#nodejs-experimental-features)).
  A package Next keeps out of the server's bundle (`serverExternalPackages` in
  `next.config.ts`, and Next's own list) that does so fails on Netlify, though
  it loads on any other Node. jsdom is one. To parse HTML into a document, use
  linkedom, which is bundled (`lib/press/page.ts`), and to read HTML as text,
  `htmlparser2`. Oxlint fails on importing jsdom, and
  `tests/checks/lambda-require.test.ts` loads each of our packages that Next
  leaves out of the bundle with Lambda's flag on.
- **The database** is reached only through `lib/server/db.server.ts`
  (Oxlint). Queries are plain SQL. One built from parts, such as a list's
  filters, uses the `sql` tagged template (`lib/server/sql.server.ts`),
  where each `${value}` is a parameter. Never count `$n` by hand. Tables
  follow `docs/database.md`, "SQL".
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
- **Links to the site** in emails and redirects are built by a `Site`
  (`lib/site-url.server.ts`), an organisation's site as this deploy serves
  it: `(await currentSite()).url(path)`. It's on the deploy's own address,
  never a request's URL or Host, which on Netlify are another host or
  anyone's to set (Oxlint), and at the address of the organisation the work
  is for (`currentOrganisation()`). Only that module makes one, so code
  that builds a link without waiting, such as an email's words, takes the
  `Site` as an argument from what called it, and can't be written without
  one. Links in pages are relative.
- **Scheduled jobs** all run in one Netlify background function,
  `netlify/functions/run-job-background/`, which POSTs to `/api/cron/<job>`
  with `CRON_SECRET`, and again while the job has more to do, for up to 12
  minutes (`netlify/scheduled.ts`). Each job's scheduled function, in its
  folder in `netlify/functions/`, only starts it, and so does the job's button
  on its page. The work stays in the app, where `lib/jobs/jobs.server.ts` says
  what runs each job, and runs it as a run of the import log, whatever the job
  does (`tests/checks/cron-runs.test.ts`).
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
    (`docs/concepts/staff-and-jobs.md`, "Imports", lists what a new job needs).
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
is in its entry in `lib/organisations.ts`. `docs/database.md`, "Each
organisation's rows", is how its data is kept apart.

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
  organisation, or the setting it needs, as an argument. Nothing keeps the
  organisation aside for later code to find, and nothing stands in
  PauseAI UK where it wasn't told: `currentOrganisation()` throws instead,
  and `tests/checks/organisations.test.ts` keeps `DEFAULT_ORGANISATION` to
  the few files that say what an address that's no organisation's is.
- **React's `cache()` holds nothing that code depends on.** It remembers
  only while React draws a page: in a Server Action or a route handler
  each call is the first (https://react.dev/reference/react/cache). It
  wraps an async read that's safe to repeat, and Oxlint refuses it around
  anything else (`REQUEST_STATE_RULE`).
- **Its parts decide what its staff pages have.** `requireStaff(part)`
  answers 404 for a part the organisation hasn't, and a person's ticks
  open only the parts it has. Code that reads `staff_permissions` itself
  passes the ticks through `permissionsAt()` first.
- **Its jobs come from what it has.** Each job in `lib/import-runs.ts`
  says what turns it on (`runsFor`): a part of the staff pages, its
  country's sources, such as its parliaments, or a line of its entry,
  such as being a chapter of PauseAI Global. No job names an
  organisation, so giving one a part gives it the jobs the part needs.
- **Its look on the staff pages is its accent and its logo**
  (`styles/tokens.css`, and `staffTitle` in its entry). The staff pages'
  design is otherwise the same for every organisation. A picture every
  organisation's staff pages show is in `public/shared/images/`.
- **Its public site is in folders named by its slug**: its pages in
  `app/(sites)/<slug>/`, its content in `lib/content/<slug>/` and its files in
  `public/<slug>/` (`tests/checks/site-folders.test.ts`). What two sites share
  is beside the folders: the marches' sections in `app/(sites)/_components/`,
  which read no organisation's content (`docs/briefings-and-marches.md`, "The
  march sign-up"), and the words of components any site or the staff pages
  use, at the top of `lib/content/`.
- **Its address.** `proxy.ts` answers a request to an organisation's
  address from that organisation's folder, so `pauseai.uk/donate` is
  `app/(sites)/pauseai-uk/(site)/donate/`. The API's routes that are no
  one site's, the webhooks, the health checks and the browser's reports,
  are at every address (`EVERY_ADDRESS` in `lib/site-hosts.ts`), and the
  rest at PauseAI UK's. An address that is no organisation's, such as a
  deploy preview's or a local server's, serves PauseAI UK's pages at the
  top, each other organisation's under its folder (`/safeai-us`), and
  PauseAI UK's staff pages.
- **A build on fixture data** serves each organisation at an address of
  its own, as the live site does, which whoever starts it tells it
  (`FIXTURE_ORIGINS` in `lib/server/fixtures/fixture-env.mjs`). Its links
  and redirects go to the organisation's address (`addressOn()`), and a
  request to one is that organisation's (`requestHost()` in
  `lib/site-hosts.ts`), so a link to the wrong organisation opens the wrong
  site, as it would live. The storyboard's server has each at a loopback
  address on its one port, `127.0.0.2` for March to Freeze AI, which a
  flow visits with `addressOf()` (`tests/storyboard/fixtures.ts`). `npm run
serve` has each at a port, whose proxy names the organisation's address
  in a header (`FIXTURE_HOST_HEADER`), as `next dev` behind it has to be
  asked as localhost. No other build reads either.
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
  `tests/checks/organisation-parts.test.ts` fails on an organisation given a
  part without the parts it needs, and has the list of what each needs.
  Before a part is added to another organisation's `parts`, go through its
  pages, its logic and its copy, and make each such thing the
  organisation's own: a setting in its entry, something the caller hands
  in, or words that are a function of the organisation. An import from
  `lib/content/pauseai-uk/` in a feature's logic or components marks one
  to look at. A part no other organisation has is left as it is.
- **Its keys to outside services are its own**, pasted into its Keys page
  (`admin/keys`), or made or set up there by the site, and kept encrypted.
  Code asks for one with `organisationKey(service)`
  (`lib/server/organisation-keys.server.ts`), never from `config`; a binding
  reads it with `key()` (`OutsideBinding`, "Server code" above). Luma's key
  and webhook secret are kept this way. A public page that reads Luma, such as
  the events list or a march's count, names its organisation rather than
  reading it from the request, so it can still be built ahead of time, and
  leaves Luma out, reporting it, if the key isn't set or can't be read, rather
  than failing the build.
- **Its name is what the site calls itself to a service** that asks each
  client to say, as Wikidata, the devolved bodies and OpenStreetMap's map
  do: "March to Freeze AI (https://marchtofreeze.ai)" (`introduction()` on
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
  a plan for one says what it does to both, and to erasure, first. A
  policy's "Last updated" date moves with its words:
  `tests/checks/privacy-policy-dates.test.ts` fails on a policy changed
  since the date it gives, and says what to record.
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
  (`lib/notifications/kinds.ts`), which the sidebar reads, and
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
- **A new contract gets a check in the same change**, in `tests/checks/`, that
  fails on comparing its kind outside its module, where that's practical, as
  `tests/checks/organisations.test.ts` does for an organisation,
  `tests/checks/campaign-kinds.test.ts` for a kind of campaign, and
  `tests/checks/providers.test.ts` for a provider. A kind whose names are
  distinct enough to find by name alone, such as the purposes of an email, is
  an entry in `tests/checks/kind-comparisons.test.ts` instead.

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
  heading or bold lead-in in its exact words. A path that starts with
  `docs/` is one of our own docs, so another project's doc is cited by its
  full link. Plans and investments may name files they propose, and
  migrations aren't checked, as one can't be edited once it's pushed.

Keep comments short, as readers skip a long one whole, including the part
that mattered. Do give the reason for anything a reader might simplify
away, such as an order that isn't obvious or a workaround for a quirk.
"Rather than" contrasts two options a reader could pick today ("a fixed
height, not max-height, so a small photo still scales up"), never the code
with what it used to be.

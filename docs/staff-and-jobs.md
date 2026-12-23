# Staff and jobs

What the staff site stands on: who can log in and what each can open, how
staff hear that something needs them, the records kept of what was
changed, and the scheduled jobs and errors. How the staff pages are laid
out is in `docs/staff-pages.md`, and when each job runs is in
`docs/operations.md`, "The scheduled jobs".

## Staff

Anyone with a pauseai.uk Google account can log in with it, paid or
volunteer (`lib/accounts/google-login.server.ts`,
`lib/accounts/auth.server.ts`). The Google account decides who can log in:
a leaver's is suspended or deleted, so Google won't sign them in. A
session they already have lasts until it ends, or an admin ends it on
`/staff/admin/accounts`.

Google sends people back only to the live site, so a deploy preview's login
goes through it: the live site passes the login on to the preview, signed
with a key only it holds, and the preview logs them in to its own database
(`docs/operations.md`, "Gmail and logging in").

The first login gives an address a staff account (`staff_accounts`), and
what it can open at the organisation it logged in to
(`staff_permissions`, from `newStaff` in `lib/organisations.ts`). Admins
open more for it on `/staff/admin/accounts`, where they can also add
someone before their first login. To limit someone who's staying, untick
what they can open rather than removing the account: after Remove, logging
in again makes a new account.

The staff site is one tree, in `lib/staff-sections.ts`: sections, which
are the sidebar's headings, each with a few parts, its links. The
dashboard (`/staff`) and Your account (`/staff/me`) are outside the tree,
and anyone logged in can open them.

An admin ticks, for each account, the sections and parts it can open at their
organisation (`staff_permissions`, a row for each organisation the account
works in). A section opens every part in it, a part added later too. An admin
is whoever can open Staff accounts. `admin@pauseai.uk` starts with an account
that opens every section, as an ordinary row the migrations add, and the last
admin can't be removed or lose Staff accounts. A session belongs to the
organisation at whose address it began. So logging someone out everywhere, or
removing them, ends only their sessions at that organisation.

Every page, download and button names its part when it calls `requireStaff()`,
which can't be called without one. Someone who can't open the part gets a page
at the same address naming the part they'd need and the admins who can tick it
(`forbidden.tsx`, beside the signed-in pages' layout). A button used on pages
in two parts names the part of what it changes. A note on a supporter needs
the supporters part, and one on a politician the politicians part. Unblocking
a politician's address needs Addresses to fix, and any other needs Blocked
addresses. `canOpen()`, and `canOpenSql()` for a query, say whether someone
can open a part, for the sidebar, the pages and who a notification is for.
`tests/checks/staff-auth.test.ts` checks every page and download names its
folder's part. The `permissions` storyboard section checks that a new account
opens only the dashboard, Your account, Press and Asks, and that none of those
holds a supporter's name or email.

A page shows the same to everyone who can open it. So what a supporter
wrote stays in Supporters: their name and words on their letter to their
MP show only on the Supporters pages. On a politician's page and in
Correspondence, and its download, the letter says "Constituent wrote",
with its campaign, date, status, the politician's replies and a link to
the letter's page, and searching Correspondence by name doesn't find the
supporter. A campaign's letter always goes to the writer's own MP, so
"constituent" is always true.

A new page in the sidebar is a part in `lib/staff-sections.ts`, with its
name in the shell's copy and its icon, and needs no migration: whoever has
its section ticked can open it at once. Its link shows a "new" tag for a
few days after each person first sees it, with nothing else to do
(`lib/accounts/nav-seen.server.ts`). A part whose entry gives the day it
went live (`added`) is new to a new account for its first days too.

### Watching

Staff watch the broadcasts, mailings, campaigns and conferences they work on,
and an email to staff about a broadcast, mailing or campaign is copied to
everyone watching it (`lib/email/watchers.server.ts`). Making one, sending a
text's words for approval, scheduling or resuming it, answering a reply to it
on the site, and publishing a campaign's letter each start someone watching
(`watchers`, one row per person and thing watched, with what started it),
unless they are already. Only a staff account watches, so a job's actions
start no one, and removing an account ends its watching.

A campaign's or mailing's watchers are told of a politician's address
blocked while letters in it are held for that address, and a campaign's
are copied into the day's report of supporters' copies that bounced.

### Notifications

Something that needs staff is a notification (`notifications`), kept open
until it's no longer true: replies to answer, a job that failed. It shows
as a strip at the top of its page, is counted in the sidebar, and is
emailed.

The words, as the pages say them and as the code names them:

| On the pages               | In the code                                  | What it is                                                                                                                                                                     |
| -------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A notification             | `notifications`, a row                       | Something that needs staff, open till it's no longer true                                                                                                                      |
| A kind                     | `NotificationKindName`                       | What sort of notification: replies on a mailing, a failed job. Each is declared in `lib/email/notification-kinds.ts`                                                           |
| A part of the site         | a part, `NotificationPartId`                 | A part of the staff site's tree (`lib/staff-sections.ts`), such as Broadcasts or Scheduled jobs. Each kind belongs to one. The "i" beside each on Your account lists its kinds |
| Watching, Watch            | `watchers`                                   | Following one mailing, campaign, broadcast or conference, by pressing Watch or by making, sending or answering it. Its notifications are then the watcher's                    |
| Notified about All, on All | deals with, `deals_with`                     | Taking on a whole part of the site: every notification in it is yours. "Deals with" is the code's name for being on All                                                        |
| All, unticked              | no `deals_with` row                          | Only the notifications that are yours anyway: about what you watch                                                                                                             |
| Yours, counted in orange   | a notification is someone's (`WHO`, `yours`) | A notification is yours if you're on All for its part, you watch what it's about, or it's your own Gmail. Others' are counted in grey                                          |
| Email, ticked              | no `not_emailed` row                         | Whether your notifications in a part are emailed to you too                                                                                                                    |

**Opening and ending one.** A feature opens a notification with `notify()`
(`lib/email/notify.server.ts`), which emails it once to the staff it's for
("Who's emailed", below). What the notification is about is a column
with a foreign key. What no table holds, such as a job's name and counts,
is in `facts`, whose type takes no one's name or address.

Each kind is declared in `NOTIFICATION_KINDS`
(`lib/email/notification-kinds.ts`), with a comment saying what it is and
when it ends. The feature that opens it says when it's still true, and
gives its words (`OpenKind`), one set that's the same on the strip and in
the email. One job sweeps them for each organisation: it ends those that
are no longer true and tries again the emails that failed
(`sweepNotifications`). It's the one of the organisation's jobs that can
sweep and runs most often (`sweeperOf()` in `lib/import-runs.ts`): the
sending, every quarter hour, for PauseAI UK, and the nightly tidying for
March to Freeze AI, which doesn't run the sending.

**Where it shows.** The sidebar counts what waits beside each part: orange
for the staff member's own, grey for others'. Each notification is a strip
at the top of its part's list. A kind whose page lists them declares so,
and shows no strip. A strip's button never goes to the page it's on. The
page's frame draws the strips, from the kinds the page names, so no page
can leave one out or say the same in words of its own
(`docs/code-rules.md`, "Pages").

**Whose it is.** A notification is someone's only while they can open its
part, and then if one of these holds:

- they're on All for its part;
- it's about a mailing, campaign, broadcast or conference they watch
  ("Watching", above). A WhatsApp template's news is for the watchers of
  each broadcast on it, and a politician's address blocked for those who
  watch a mailing or campaign with letters held for the address;
- it's their own Gmail that was disconnected, which is only ever its
  owner's.

Someone is always on All for each part: a change that would leave a part
with nobody is refused, whether to what someone's on All for, their
permissions or their account's removal (`leavesNobody` in
`lib/accounts/deals-with.server.ts`). Someone is offered only the parts
they can open.

**Who's emailed.** Each person ticks, for each part, whether it's emailed
to them, and an admin can on their page; unticked is a row in
`not_emailed`. A notification goes in one email to all the staff it's for
but those who asked not to be emailed about its part. A Gmail's is always
emailed to its owner.

## Saved filters

A saved filter is a staff list's filters under a name, for everyone who can
open that list (`saved_filters`, `lib/server/saved-filters.server.ts`, and
`ui/SavedFilters` for how it looks). Politicians, Supporters, Events and the
audit log have them. Anyone who can open a list can update, rename or delete
any of its saved filters. The audit log records each change by the filter's
ID and list, never its name or parameters, which can name a supporter.

A saved filter holds the list's URL parameters (`savedParams()`,
`lib/saved-filters.ts`): the search and every filter, the tab and the sort.
It never holds the page, or who a mailing or broadcast is being chosen for.
The lists that have saved filters (`SAVED_LISTS`) aren't `FILTER_LISTS`
(`lib/stored-filters.ts`), which is the lists a mailing or a broadcast can
be to.

Filters live in the URL, so loading one is a link to its parameters and
`saved=<id>`, which every link in the bar keeps. Nothing is held in the
browser: each page compares its URL with the filter it names to know
whether it's been edited.

A saved filter can hold a value that has since gone, such as a deleted
ask (its list's `filter-problems.server.ts`). The list leaves that value
out, the page says so over the list, and it doesn't count as an edit.

Erasing a supporter takes their exact names, emails, phone numbers and
postcode, ignoring case, out of every saved filter's name and typed
parameters (`docs/data-protection.md`).

## The audit log

Every change made by staff, or by something acting on its own, records who,
what and the details (`audit_log`, written by `logChange()` in
`lib/server/audit.server.ts`). The actor is a staff email, or the name of
what did it, such as `controlai`, `postmark`, `send-mailings` or `google`.
Admins read the log at `/staff/admin/audit-log`
(`lib/oversight/audit-log.server.ts`). An entry is kept for a month. One
that's part of a politician's history is kept while the politician is
(`lib/jobs/log-retention.server.ts`).

### What is logged, and when

Every change to a record about a person or a politician is logged once,
against that record, by whoever or whatever made it, in the same
transaction as the change. So the record's own page can tell its history
(`politicianHistory` in `lib/politicians/records.server.ts`; a supporter's
history comes from the records themselves). A job that changes many
records logs one summary entry for the run, and one entry per record it
changed.

Reading is logged only where the data is personal and leaves the site: each
download of a list of supporters or their blocked addresses.

Each action, and the details logged with it, is declared in `AuditDetails`
(`lib/audit-events.ts`), and `logChange()` takes nothing else. An entry
under a name nothing writes today is declared beside them
(`EarlierAuditDetails`), so the log's pages can read it while it's kept.

Details don't name a supporter. A supporter is given by `id`, and an erasure
by its reference, so the log stays after the person is gone. A blocked
address may be a supporter's, and a download's filters may name one. A
politician's details are public, so theirs are logged in full.

A new kind of change adds its action and details to `AuditDetails`, and
logs itself inside the change's transaction. If it changes a politician,
it names `id` or `politicianId` so `politicianHistory` finds it. If it
blocks or frees an address, it names `address`.

## Imports

A job that copies data in from outside: each body's members, ControlAI's
letter and its statement, the EDM's signers, the Luma import, the CiviCRM
import, the Gmail reading, the press survey, and a country's postal codes.
Two more jobs don't import but run on a schedule all the same, the
15-minute sending and the nightly tidying. `JOBS` in `lib/import-runs.ts`
lists them all, each with its schedule. Whatever a scheduled job does, it
goes here, despite the name (`docs/code-rules.md`, "Scheduled jobs").

Each job runs on a schedule or when staff press its button, and every run is
recorded (`import_runs`): who started it, how it ended, the job's own
account of what it found, and its problems, which are what went wrong
along the way without stopping it (`lib/server/problems.server.ts`). Each
problem is one its feature declared (`lib/problems.ts`), kept by its code,
such as `letters.copyNotSentYet`.

A problem is red when the job isn't doing its work, as when Gmail refuses
an inbox, and amber when the job did its work and left something for
staff to tidy, as a contact's badly formatted phone number. A run with a
red problem is red, "Not working"; one whose problems are all amber is
amber, "Problems".

Staff are told of a failure, or of a problem the run before didn't have, by
its code ("Notifications", above). So a job that keeps going wrong in the same
way says so only once until a run goes right, even if it's about a different
letter or event each time (`lib/server/import-runs.server.ts`). A problem with
an alert of its own, such as a Gmail account Google disconnected, is marked
told, so the run's notification leaves it out. A run that went wrong only
because a service was slow or down for a moment is tried again a few minutes
later, and staff are told only if the last try goes wrong too
(`docs/operations.md`, "When a service fails for a while"). A run can be held
for staff to decide on, as a body's import that would change too much is.

`/staff/admin/scheduled-jobs` shows each job's newest run on a card, and
each job's own page (`/staff/admin/scheduled-jobs/<slug>`) has its button
and every run it keeps. How long runs are kept is in
`lib/jobs/log-retention.server.ts`: never less than the health check's
rule looks back, three scheduled times in a row, so a monthly job's are
kept three months. How a job's page gathers its many
runs is in `docs/staff-pages.md`, "A job's log".

One run of a job goes at a time, whoever starts it, its schedule or a staff
member's press (`runJob()` in `lib/jobs/jobs.server.ts`). A run started
while another is going doesn't go, and keeps no run, as it did nothing.

Each run is a request to the site, which Netlify stops at 30 seconds. So a
job with more to do than that, as the Luma import has, works for its budget
(`JOBS`), keeps its place, and says in its result what's left for the next
run.

A new job needs these eight things. The compiler names each of the first,
second, fifth and sixth that's missing, and a test each of the rest:

- its declaration in `JOBS` (`lib/import-runs.ts`), every field of it: its
  page's slug, schedule and cron, its budget, whether it's called again while
  it has more to do, whether a run can leave work or be routine, the keys it
  needs, and whether it sweeps the notifications. Its result's type goes under
  the same name in `JobResults` (`lib/import-run-types.ts`);
- a function that does it inside `asRun()`, which keeps the run and takes
  only that job's result, named in `RUNS` (`lib/jobs/jobs.server.ts`,
  `tests/checks/cron-runs.test.ts`);
- its route, `app/api/cron/<job>/route.ts`, running the same function
  (`app/api/cron/routes.test.ts`, `tests/checks/cron-runs.test.ts`);
- its scheduled function in `netlify/functions/<job>/`, with the same cron
  (`netlify/scheduled.test.ts`);
- how a run of it shows, in `VIEWS` (`Run.tsx`);
- its words: its title (`jobTitles` in `lib/import-runs-copy.ts`), and its
  icon and description (`SOURCES` and `ABOUT` in `ImportJob.tsx`), each
  link of which names the place it leads to, so it shows as a link only
  where the organisation has that place;
- its name in the `import_runs` CHECK, in a migration
  (`netlify/database/check-constraints.test.ts`);
- the organisations that run it, in each one's `jobs`
  (`lib/organisations.ts`; `lib/import-runs.test.ts` fails on a job that
  runs for none).

No code asks which job it has by its name: what differs between jobs is a
field of the declaration, or an entry of one of those tables
(`tests/checks/job-names.test.ts`).

## Errors

What goes wrong outside a job's run is kept, so that it reaches someone
(`errors_seen`, `lib/oversight/errors-seen.server.ts`). The problems a job
reports as it runs are its run's ("Imports", above), not these. Three things
are kept:

- **An error the server throws** in a page, a route handler, a Server
  Action or the proxy, which Next hands to `onRequestError`
  (`instrumentation.ts`,
  https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation).
  A job that fails is one of these too. A job reports the errors it expects
  as problems and carries on, so one that stops it is a bug.
- **A problem reported outside a run**: code that catches an error and
  carries on calls `problem()` (`lib/server/problems.server.ts`), which in a form
  or a webhook has no run to keep it on.
- **An error in a visitor's browser**, which the server never sees, posted
  to `/api/browser-error` by an error page (`app/global-error.tsx`) or by
  a listener for anything else thrown from our own scripts
  (`components/layout/ErrorReporter.tsx`, `lib/browser-errors.ts`).

**One row an error.** Two happenings are the same error when their key
matches: what was running, where, the error's class, and its words with what
varies taken out, so "No politician 4127" and "No politician 4128" are one
(`lib/oversight/error-key.ts`). Where it was is the route's pattern, never the
request's path, which can hold an ID or a token. A Postgres error is known by
its code and constraint, and nothing of its message, which can quote the value
it refused. The key is coarse on purpose, for the reason at the top of that file.

**Who's told.** Each error to do is a notification, counted beside Errors
("Notifications", above). It's emailed when it's new, and at most once a day
while it goes on, with a limit on how many go in an hour. An email holds the
error's words with what varies taken out, never as thrown, as what's sent to
Gmail can't be erased from here. What a browser throws that doesn't lose the
page is kept and never emailed about, as much of it isn't ours (extensions,
in-app browsers), unless its words have earned an email
(`BROWSER_WORDS_EMAILED`). Nothing is kept in development, where the error is
on the screen. Three things never reach the hook, as Next answers them itself,
so none is kept: a missing page, a redirect, and a Server Action posted from a
browser still on an older deploy.

**What a browser posts is whatever anyone sends.** So the route guards
itself. It takes only a page of the site's own, caps what it keeps, and
keeps only so many new errors from browsers in an hour. Their emails have
an hour's limit of their own, so junk can't use up the server's and hide a
real error, and an email about one says which page, and quotes none of it.

**What people see.** Admins see every error at `/staff/admin/errors`, and
mark one done from its page; happening again moves it back to To do.
Marking it done changes neither when the next email is due nor what it
says. The nightly tidying deletes an error not seen for a month, so one
that's fixed drops off by itself.

The site being down, or a scheduled job that stops running, keeps nothing
here. The health checks (`/api/health`, `lib/oversight/health.ts`) are for
those, read by a monitor outside the site (`docs/operations.md`, "The
health checks"). Two things aren't covered yet:
a check that refuses everyone without throwing, such as a broken spam
check on letters to MPs, and mapping a browser's minified stack trace back
to the source.

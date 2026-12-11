# Local development

How to set up and run everything on your own machine: the site, the
database, Email your MP, the staff interface, and the tests. The README has
the short version, and `.env.example` lists the environment variables.
Deploying the live site and keeping it running is in `docs/operations.md`.

## What you need

- **Node 24**, at 24.22.1 or later. It's the version in `.nvmrc`, which
  Netlify and CI use too. `npm install` refuses anything else (`engines` in
  `package.json`, with `engine-strict` in `.npmrc`).
  `tests/checks/node-version.test.ts` fails if the two name different
  versions.
- **Docker**, to run Postgres 18 from `docker-compose.yml`. That matches
  production: Netlify Database runs PostgreSQL 18, and CI uses 18 too. You
  can use a Postgres 18 installed natively instead (below).
- **`psql`**, Postgres's command-line tool, on your path. The scripts use it
  to make databases and apply migrations.
- **Chromium and Firefox for Playwright**, for the browser tests and serving
  a branch. `npm run browsers` installs them. Use it rather than a plain
  `npx playwright install`, which deletes any browser in Playwright's cache
  (`~/.cache/ms-playwright`) that no installation it can see needs. Every
  checkout and container shares that cache, so a checkout at another path,
  or in another container, would lose its browsers.

You don't need the Netlify CLI. The site runs with plain `npm run dev`.

## Install

```bash
git clone https://github.com/PauseAI-UK/pauseai.uk.git
cd pauseai.uk
npm install
```

Optionally, `npm run hooks:install` sets up Git hooks, with
[prek](https://prek.j178.dev/):

- On a commit, one runs Prettier, Oxlint and Stylelint on the files you
  commit, in a couple of seconds, and stops the commit if they fail.
  Prettier formats the files itself, so after it stops a commit, `git add`
  them and commit again.
- After a checkout or a merge, another writes `investments/ranked.txt`
  again.
- Before a push, two more check the migrations ("Adding a migration",
  below).

The hooks are in `.pre-commit-config.yaml`. CI runs the checks and more
either way. Git doesn't copy hooks with a clone, so each clone needs this
once. Its worktrees share them.

### Worktrees

To work on a branch beside another, give it a worktree of its own:

```bash
npm run worktree -- fix-footer
```

That:

1. fetches;
2. adds `tmp/worktrees/fix-footer` under the main checkout, as a new branch
   from `origin/main` (the folder is gitignored);
3. runs `npm ci` there;
4. prints the ports its storyboard will use, and the number its first
   migration would take.

Each checkout has its own databases, outboxes and ports for the storyboard
(`tests/checkout.mjs`), so worktrees can run it at the same time. They
share main's frames, in the main checkout's
`test-results/storyboard-frames/` (`docs/testing.md`, "They're kept by
tree").

The branch tracks nothing, so push it the first time with
`git push -u origin fix-footer`.

When its PR has merged, remove it. PRs are squash-merged, so
`git branch -d` refuses the branch and `git branch --merged` doesn't list
it. Instead:

1. `gh pr list --head fix-footer --state merged` confirms it merged.
2. Check the branch holds nothing the merge lacks, by comparing the two
   patches, where `<merge>` is the squashed commit on main:
   `diff <(git diff $(git merge-base fix-footer <merge>^) fix-footer) <(git diff <merge>^ <merge>)`.
   If they differ, keep the branch.
3. If it's being served, stop that first (`npm run serve -- fix-footer --stop`).
4. `git worktree remove tmp/worktrees/fix-footer`, without `--force`: if
   it has uncommitted work, git refuses, and the work is kept.
5. `git branch -D fix-footer`.

## Postgres

Email your MP, the staff interface and the signatories list on `/campaigns`
read and write a Postgres database. So do some unit tests. The march
sign-up keeps each registration in the database too, but still registers
people when there's none. Every other page works without one.

### Start it

**With Docker (the default):**

```bash
docker compose up -d
```

That starts two Postgres 18 servers, from `docker-compose.yml`:

| Service   | Port | For                                | Kept                                          |
| --------- | ---- | ---------------------------------- | --------------------------------------------- |
| `db`      | 5432 | the dev server's database          | in a Docker volume, between restarts          |
| `db-test` | 5433 | the throwaway databases tests make | in memory only, with durability off for speed |

You still need `psql` on your machine:

- on a Mac, `brew install libpq && brew link --force libpq`;
- on Debian or Ubuntu, `sudo apt install postgresql-client`.

`docker compose down` stops the servers. `docker compose down -v` also
deletes the dev data.

**Natively, instead:**

- **Mac:** install [Postgres.app](https://postgresapp.com). Open it, click
  **Initialize**, then put its tools on your path and open a new terminal:
  ```bash
  sudo mkdir -p /etc/paths.d && echo /Applications/Postgres.app/Contents/Versions/latest/bin | sudo tee /etc/paths.d/postgresapp
  ```
- **Debian or Ubuntu:** `sudo apt install postgresql`, then
  `sudo -u postgres createuser --superuser "$(whoami)"`.

### Tell the site and the tests where it is

Your local settings live in `.env.local`, which git ignores. Start from the
example:

```bash
cp .env.example .env.local
```

Two settings in it say where Postgres is:

| Setting             | What it is                               | Docker (the example's)                                      | Postgres.app                         | apt                                                  |
| ------------------- | ---------------------------------------- | ----------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------- |
| `NETLIFY_DB_URL`    | the dev server's database                | `postgresql://postgres:postgres@localhost:5432/pauseai_dev` | `postgresql://localhost/pauseai_dev` | `postgresql:///pauseai_dev?host=/var/run/postgresql` |
| `TEST_DATABASE_URL` | the server tests make their databases on | `postgresql://postgres:postgres@localhost:5433/postgres`    | delete it                            | delete it                                            |

Tests read only the `TEST_DATABASE_URL` line of `.env.local`, so its other
settings never reach them. Without that line, tests use the usual `PG*`
variables. Without `PGHOST` either, they start a Postgres of the checkout's
own, with its files in memory, which needs `initdb` on your path
(`docs/testing.md`, "Where Postgres is"). The Postgres user must be able to
create databases, as every test file makes its own.

### Make a database for the dev server

First, in `.env.local`:

- set `TEST_MP_EMAIL` to your email;
- keep the example's `DATA_FIXTURES=1`, for fake supporters to look at;
- set `GMAIL_TOKEN_KEY` to the output of `openssl rand -base64 32`. With
  it, `db:reset` connects the fake letters inbox. Without it, a letter you
  send waits unsent.

Then:

```bash
npm run db:reset
```

This:

- drops the database `NETLIFY_DB_URL` names, if it exists, and creates it
  empty;
- applies every migration in `netlify/database/migrations/`, in order, as
  Netlify does;
- adds the test MPs (`lib/politicians/test-mps.json`), whose letters go to
  `TEST_MP_EMAIL`:
  - Testy McTestface MP, found by postcode ZZ99ZZ;
  - Signy McTestface MP (ZZ99ZS), who has already signed the letter to the
    PM;
  - Nomail McTestface MP (ZZ99ZN), who has no email, to see what the form
    says then;
  - Backy McTestface MP (ZZ99ZB), who signed ControlAI's letter backing the
    Sobel bill, so the bill's letter thanks them;
  - Bouncy McTestface MP (ZZ99ZH), who always has
    `no-such-mailbox@pauseai.uk`. That address doesn't exist, so letters to
    them bounce.
- with `DATA_FIXTURES=1`, adds fake data to every table, so every staff
  page has something on it and the home page's dashboard has a number in
  each tile. It comes from `tests/fixtures/staff-data.sql`, then the site's
  own linking, which makes the supporters, then `staff-data-linked.sql`
  beside it. The files' own comments say what each part is for, and their
  dates are relative to when they run. They hold:
  - the fixture services' people, events and politicians, under their own
    IDs, so an import writes the same rows rather than doubling them;
  - made-up supporters, letters in every state with their replies and
    bounces, statuses, and every job's runs;
  - staff accounts beside the migration's admin: jo@pauseai.uk (every
    part but Admin's, with Scheduled jobs, and a kept session), and
    samuel.whitlock@pauseai.uk and policy@pauseai.uk (every part but
    Supporters' and Admin's, with Scheduled jobs).

  With `DATA_FIXTURES=1` and no `TEST_MP_EMAIL`, the test MPs still go in,
  with `test-mp@parliament.example`, since the letters go to the fixture
  outbox anyway. The storyboard's flows start without the fake data, from a
  database with only the test MPs.

  `npm run fixture-urls` lists the fake data's staff pages by name, with
  each one's path, for sending someone to a page on their own machine.

Run `db:reset` again whenever you want a clean database. It wipes
everything. It refuses a URL that isn't on your own machine, so it can't
touch the live database.

### Keeping it up to date

After pulling a branch with a new migration, apply what your database
hasn't had, keeping its data:

```bash
npm run db:migrate
```

It applies each pending file in `netlify/database/migrations/` in order,
each in its own transaction, and records it in the database's
`schema_migrations` table, which `db:reset` fills too. That table is only
for local databases: Netlify keeps its own record of what it has applied
on deploy. Like `db:reset`, `db:migrate` refuses a database on another
machine.

The dev server checks the table when it first connects, and says in its
terminal when the database is behind. Only `next dev` checks: production
and previews run on databases Netlify has migrated.

A database with no `schema_migrations` table has no record of what it has
had, so say once which migration it's up to:

```bash
npm run db:migrate -- --applied-up-to 0011
```

That records 0001 to 0011 as applied, then applies the rest.

### Adding a migration

1. Add a file to `netlify/database/migrations/`, numbered after the last:
   `0003_what_it_does.sql`. It must be backward compatible (expand, then
   contract), and work with or without a transaction around it
   (`docs/code-structure.md`, "Migrations").
2. `npm run db:schema` rewrites `netlify/database/schema.sql`, the whole
   schema as the migrations leave it, and `netlify/database/migrations.txt`
   ("The list of migrations", below). It needs `pg_dump` 18.
3. `npm run db:migrate` applies it to your dev database.
4. Commit the migration with both files. The PR then shows both the
   migration and what it does to the schema. A unit test fails while
   `schema.sql` is out of date.
5. Give the PR the `migration` label, so the open PRs whose merge order
   matters can be seen at a glance.

Once pushed, a migration can't change. Netlify applies it to the PR's
preview database, and then refuses it if it has changed. CI's "Types,
migrations" job fails if a migration on main or in the branch's last push
has changed, and the pre-push hook (`npm run hooks:install`) stops such a
push (`scripts/migrations-unchanged.mjs`). To change a pushed migration,
add a new one.

Netlify applies migrations in the order of their numbers. It refuses one
numbered at or below the highest it has applied ("added out of order"),
which fails the deploy. So:

- a branch's migration must be numbered after main's last when it merges,
  not just when it began;
- a PR's migrations are consecutive. Its first takes the number after
  main's and every open PR's; each one after follows its own last, even if
  another open PR has since taken that number. Never skip over another
  PR's number: the two PRs' migrations would interleave, so whichever
  merged second would have some below main's last.
- when two open PRs' migrations clash, whichever merges second has its
  migrations renumbered to follow main's last. If they've been pushed,
  that takes a new branch and a new PR, and the old PR is closed: a pushed
  migration can't be renamed.

`scripts/migration-order.mjs` checks this:

- CI's "Types, migrations" job fails if a new migration doesn't come after
  main's. Its checkout of a PR is the branch merged into main. It fails, too,
  if the PR's own commit lacks one of main's migrations, as its preview
  would fail to deploy (`docs/operations.md`, "Deploying").
- The gate and the pre-push hook check the same against `origin/main`, and
  warn of an open PR with the same number (from `gh`). The pre-push hook
  fetches main first, and refuses a push that lacks one of main's
  migrations. The gate only warns of one.
- They and `npm run worktree` say the number to take next.
- All three fail while the list of migrations is out of date (below).

Gaps in the numbers are fine.

#### The list of migrations

`netlify/database/migrations.txt` names every migration, a line each in
order. `npm run db:schema` writes it.

It's there so that two PRs that each add a migration conflict, as each
adds a last line. Without it both could merge, since nothing checks a PR's
numbers again when another PR merges, and Netlify would refuse the second
on main's deploy.

When a PR conflicts there, rebase it onto `origin/main` and run
`npm run db:schema` again. `scripts/migration-order.mjs` then says whether
its numbers still come after main's or need renumbering, as above.

### Collation

A database's collation is how Postgres sorts and compares its text. It's
fixed when the database is made.

Production's collation (Netlify's `netlifydb`) is the builtin `C.UTF-8`,
which sorts by code point. Every capital comes before every lowercase
letter, and accented letters come after z: `apple` sorts after `Zack`, and
`Émile` last. The Postgres Docker image's default is `en_US.utf8`, which is
dictionary order, and a server you install may have another.

So every database the repo makes has production's collation, whatever its
server's default:

- `scripts/fresh-database.mjs` creates each one with it
  (`PRODUCTION_LOCALE`), the dev database from `npm run db:reset` included;
- CI's Postgres is started with it too (`POSTGRES_INITDB_ARGS` in
  `.github/workflows/ci.yml`).

A test that sorts text therefore gets what production gets. No query names
a collation, so on the live site a list sorted by name is in code-point
order, not dictionary order.

To see a database's collation:

```sql
select datlocprovider, datcollate, datlocale from pg_database where datname = current_database();
```

Production's gives `b`, `C.UTF-8`, `C.UTF-8`.

### Looking inside

```bash
psql postgresql://postgres:postgres@localhost:5432/pauseai_dev   # your NETLIFY_DB_URL
```

```sql
select n.name, p.constituency, n.email from politicians p join notable_people n using (id) where p.is_test;
select l.id, l.status, f.email, l.created_at from letters l join letters_from_supporters s using (id) join form_entries f on f.id = s.entry_id order by l.id desc;
select * from letter_events order by id desc limit 20;
```

## Run the site

There are two ways to run it: with fake outside services, or with real ones.

### With fake outside services (start here)

```bash
npm run dev
```

The example `.env.local` sets `DATA_FIXTURES=1`, which makes this a fixture
build. In one, every call to an outside service gets a canned answer from
its fake in `lib/server/fixtures/fakes/`. Nothing leaves your machine, and
you need no keys. Leave a service's keys blank. A real key set in
`.env.local` changes nothing, as the call still gets the canned answer.
Where the code checks for a key before calling a service at all, as for
WhatsApp, a fixture build uses the fake's own key, so the pages behave as
if the service were set up. Without `DATA_FIXTURES`, a blank key means the
service is off, as on a deploy preview.

The fakes you meet first:

| Service           | What the fixture does                                                                                                                                                                                                                                                                                                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Luma              | A few made-up events and guests, a test's own events, guests and contacts too, and the guests a form adds (`lib/server/fixtures/flow-luma.ts`), and every event's guest counts (1,234 going)                                                                                                                                                                                  |
| postcodes.io      | Places a few postcodes and towns, and knows the constituency of two: SW1A 1AA (Cities of London and Westminster) and M1 1AE (Manchester Central). Any other postcode is "not found". The test postcodes never ask it.                                                                                                                                                         |
| The bodies' lists | Each body's members (`lib/server/fixtures/politician-lists.ts`): three MPs and a Lord with only the Lords' shared inbox, from Parliament; an MSP, a member of the Senedd and an MLA; why a member left, from Parliament's Members API; the MSP's and the Senedd member's genders, from Wikidata; and ControlAI's statement, linking to five of them                           |
| Turnstile         | Accepts every token                                                                                                                                                                                                                                                                                                                                                           |
| Postmark          | Accepts every email, without needing a token, and writes each one to a mail file (`.eml`) in `OUTBOX_DIR`, or `tmp/outbox/` in the dev server.                                                                                                                                                                                                                                |
| Google (Gmail)    | Connects any account with no consent screen, naming it from its address (policy@ is "Policy"); sends nothing, writing each email to the outbox as Postmark's fake does; reads an empty mailbox, but for the letters inbox (`LETTERS_INBOX`), which keeps what it sends, and any account's mail a test writes to `LETTERS_INBOX_DIR` (`lib/server/fixtures/letters-inbox.ts`). |
| WhatsApp          | Our number, +44 7700 900000, with a messaging limit of 250 a day; takes every text and template sent for approval, writing each to the outbox as a text file (`.txt`): a text's template and the fields filled in, or a template's words, footer and button; approves nothing itself, as approval comes by webhook (`lib/server/fixtures/whatsapp.ts`).                       |

The other services (CiviCRM, Stripe, Anthropic and Google News among them)
have fakes in the same folder.

#### Send a letter to the test MP

1. Open http://localhost:3000/campaigns.
2. Enter any name, and postcode `ZZ99ZZ`. The page for writing the letter
   opens, to Testy McTestface MP.
3. Fill in an email and an address, then go to the preview, and send it
   from there. Without its keys, Turnstile isn't needed.
4. The letter is sent. It's the newest `.eml` file in `tmp/outbox/`, with
   its PDFs attached. Open it in a mail app or a text editor.

Once you've logged in with an account that opens Supporters, `/staff/supporters/campaigns`
shows the letter, on its campaign's page.

The other test postcodes show other cases. Outside production, the form
lists the test postcodes under its postcode field.

- ZZ99ZS finds an MP who has already signed, so the letter to the PM moves
  on to the bill. Look it up to see a campaign's page move on to the next.
- ZZ99ZN finds an MP with no email, so there's no letter to write.
- ZZ99ZB, on the bill's page, finds an MP who signed ControlAI's letter
  backing the bill.

#### Write to a real MP

Outside production, letters can only go to the test MPs. That's checked
when a letter is sent, so locally you can look a real MP up but not send to
them.

With fixtures, the fake data from `npm run db:reset` has the fixture
politicians, so postcode `SW1A 1AA` finds Polly Placeholder.

#### Log in to the staff interface

Open http://localhost:3000/staff/login. In a fixture build the login card
has a hatched purple box under it, the dev login. Each of its buttons signs
you in at once, with no email. There's a button for:

- each account. admin@pauseai.uk is the one every database starts with,
  opening every section. The fake data adds jo@pauseai.uk,
  samuel.whitlock@pauseai.uk and policy@pauseai.uk.
- the letters inbox (`LETTERS_INBOX`).
- nobody@pauseai.uk, which has no account until you log in as it.

The dev login exists only with `DATA_FIXTURES=1`. Its route is a 404
anywhere else.

To go through the real login instead, press the card's button. The fixture
build's Google comes straight back as staff@pauseai.uk, or as the address in
the `fixture_google_account` cookie, if the browser has one, as the storyboard
sets it. Any pauseai.uk address can log in, and the first time gets an
account that opens Press and Asks (PauseAI UK's `newStaff` in
`lib/organisations.ts`). An admin gives it more on
`/staff/admin/accounts`.

You're then at `/staff`, logged in for a day, or for 30 days with "Keep me
signed in" ticked.

A local build without `DATA_FIXTURES=1` can't log in with Google, as Google
sends people back only to the live site. Its login card takes your
pauseai.uk address instead, and prints a link in the dev server's terminal
("Log in as …"), which logs you in once, for 15 minutes
(`lib/accounts/local-login.server.ts`).

#### See every component

http://localhost:3000/gallery is the component gallery: every component and
its variants, a page per group, on fixture data. It's there only with
`DATA_FIXTURES=1`. See `docs/testing.md`, "The component gallery".

### With real outside services

Delete `DATA_FIXTURES` from `.env.local`, and fill in the keys you need.
`.env.example` explains each. Things to know:

- **Politicians.** After `npm run db:reset` without `DATA_FIXTURES`, the
  database has only the test MPs. Import the real politicians from each
  body's list:

  ```bash
  # With CRON_SECRET=dev in .env.local:
  for job in import-parliament import-scottish-parliament import-senedd import-ni-assembly; do
    curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/$job
  done
  ```

  Then any real postcode finds its MP.

- **Turnstile.** With both keys left out, the check is skipped, in any
  build. With just one set, every letter is refused. The exception is the
  dev server with only the site key, where the check is still skipped. To
  see the widget, use Cloudflare's test keys, which always pass: site key
  `1x00000000000000000000AA`, secret
  `1x0000000000000000000000000000000AA`. A production build refuses the
  test secret.
- **Postmark.** Use the test token `POSTMARK_API_TEST`, which accepts emails
  without sending them. A real server token sends real emails, so only use
  one with the test MP and an inbox you own.
- **Staff login.** Google sends people back only to the live site, so the
  login card takes your pauseai.uk address and prints a link in the dev
  server's terminal ("Log in to the staff interface", above).
- **Global's CiviCRM.** The hourly import needs the UK chapter's key and
  our Cloudflare Access token for the CRM. Where they're kept, and the
  API's spec, are in `docs/operations.md`, "Global's CiviCRM". Fixture
  builds answer from `lib/server/fixtures/civicrm-contacts.json`.
- **WhatsApp.** Texts to supporters go by Meta's WhatsApp Cloud API
  (`lib/server/outside-services/whatsapp.server.ts`). Its four settings are
  set in Netlify for production alone, so a deploy preview can't send from
  the real number, and without them nothing sends a text. Setting up the
  Meta app and its webhook is in `docs/operations.md`, "WhatsApp". Fixture
  builds, the dev server's too, talk to a fake with keys of its own
  (`lib/server/fixtures/whatsapp.ts`), and the storyboard posts its
  webhooks itself, signed with the fixture's secret.

### The march sign-up and Luma

The march sign-up adds each person who registers to a Luma event as a
guest. It shows how many Luma has approved beside the hero's button and in
the form's corner. It needs the organisation's Luma key, from the calendar
that owns the event (Luma Plus): pasted into its Keys page, or for PauseAI
UK `LUMA_API_KEY` locally. AI Treaty Now's march form takes the key from
its Keys page alone, and keeps a sign-up it couldn't send for the Luma
import to send once the key is there.

The event is `MARCH_EVENT_ID` in `lib/events/march.server.ts`, the next
march's, and `MARCH_FORM` beside it is the form its sign-ups are kept as.
`MARCH_EVENT_ID` is the event's API ID (`evt-…`). To find one, open the
event's manage page on Luma, where the ID is in the address
(`luma.com/event/manage/evt-…`). A new march needs both constants changed,
its facts in `lib/content/pauseai-uk/march.ts`, a page of its own, and a migration
that allows its form.

Every deploy, a deploy preview's too, registers people for the march's own
event, and counts its guests. The March for an AI Treaty's is
`TREATY_MARCH_EVENT_ID` beside it. When registering fails, the server log
says why.

The count is Luma's, cached for a minute. The page is rendered with it, and
an open page asks `/api/march/signups` again each minute. When Luma can't
say, the page shows no count.

To try it end to end, register with a real address. Luma drops addresses
at throwaway mail services without saying so: it answers that none were
skipped, but never adds them (mail.tm and Guerrilla Mail, tried in
October 2026).

The March for an AI Treaty's form, AI Treaty Now's, adds no one to Luma.
It keeps each sign-up as a form entry of AI Treaty Now's
(`TREATY_MARCH_FORM` in `lib/content/ai-treaty-now/march.tsx`), past
Turnstile, through a route beside its page
(`app/(sites)/ai-treaty-now/register/`). Locally
the page is at `/ai-treaty-now`.

## Things that run on a schedule, or from outside

None of these run under `npm run dev` by themselves. Call them by hand.

**The scheduled jobs.** Each job is a route under `/api/cron/`, which Netlify calls at the job's time. Locally, a
job's button on `/staff/admin/scheduled-jobs` runs it in the site itself, and a call by hand, with `CRON_SECRET=dev`
in `.env.local`, runs it as its schedule would:

```bash
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/import-parliament   # MPs and peers from Parliament's list
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/import-controlai    # ControlAI's letter's signatories
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/import-luma         # the Luma import; with fixtures, the fixture calendar
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/tidy-logs           # deletes what the import and audit logs no longer keep, and empty drafts
curl -X POST -H "Authorization: Bearer dev" -H "Content-Type: application/json" -d '{"org": 2}' localhost:3000/api/cron/import-postal-codes   # AI Treaty Now's list of ZIP codes, from GeoNames; with fixtures, a few of them
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/send-mailings       # sends what the letters inbox has queued, then starts the mailings due and sends for a few seconds
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/read-gmail          # reads the connected Gmail accounts for replies and bounces, and relays the letters inbox's
```

Every job, with when it runs on Netlify and what it needs, is in
`docs/operations.md`, "The scheduled jobs".

**Postmark's webhooks.** Set `POSTMARK_WEBHOOK_USER=postmark` and
`POSTMARK_WEBHOOK_PASSWORD=secret`, then post payloads in Postmark's
format:

```bash
# A hard bounce. Use a message_id from the email_sends table, and its address.
curl -u postmark:secret -H 'Content-Type: application/json' localhost:3000/api/postmark/bounce \
  -d '{"RecordType":"Bounce","MessageID":"<id>","Email":"<address>","Type":"HardBounce","Description":"Unknown user","Inactive":true,"CanActivate":true}'

# A reply to a letter sent before the letters inbox. Send it to the letter's address: its postmark_mailbox in
# letters_from_supporters, @letters.pauseai.uk.
curl -u postmark:secret -H 'Content-Type: application/json' localhost:3000/api/postmark/inbound \
  -d '{"FromFull":{"Email":"test-mp@parliament.example","Name":"Testy"},"ToFull":[{"Email":"<postmark_mailbox>@letters.pauseai.uk"}],"CcFull":[],"Subject":"Re: hello","TextBody":"Thanks."}'
```

With `POLICY_INBOX` set, the reply is forwarded there too. With fixtures,
both copies land in the outbox.

**The letters inbox.** With fixtures, `npm run db:reset` connects the fake
letters inbox (`LETTERS_INBOX`, with `GMAIL_TOKEN_KEY` set), so letters go
from it and land in the outbox. The dev server's fake Gmail keeps mail to
the inbox in memory (`lib/server/fixtures/letters-inbox.ts`). With
`LETTERS_INBOX_DIR` set to a folder, a file in its `default/` subfolder is
delivered to the inbox the next time the inbox is read. So to answer a
letter as its MP:

1. Write the reply as a mail file in that subfolder. Address it to the
   supporter's proxy, and give it, as its first such header,
   `Authentication-Results: mx.google.com; dmarc=pass header.from=<the From's domain>`.
2. Run `read-gmail` above.

**Luma's webhook.** Set `LUMA_WEBHOOK_SECRET=whsec_dev`, which is PauseAI
UK's until one is pasted into its Keys page, then post a
payload in Luma's format, signed as Luma signs it:

- The `Webhook-Signature` header is `t=<unix seconds>,v1=<hex>`. The hex is
  the HMAC-SHA256 of `<t>.<body>` with the secret. A timestamp over five
  minutes old is refused.
- The `Webhook-Id` header is the delivery's ID, which stops a redelivery
  counting twice.

```bash
BODY='{"type":"calendar.person.unsubscribed","data":{"id":"usr-1","email":"someone@example.com"}}'
T=$(date +%s)
SIG=$(printf '%s.%s' "$T" "$BODY" | openssl dgst -sha256 -hmac whsec_dev | sed 's/.* //')
curl -H 'Content-Type: application/json' -H "Webhook-Id: msg_1" -H "Webhook-Signature: t=$T,v1=$SIG" \
  localhost:3000/api/luma/webhook -d "$BODY"
```

The address gets an open row in `opt_outs`. A `calendar.person.subscribed`
payload for the same address closes the row.

## Serving a branch

To click around a branch from another machine (the Mac a container runs
on, say), on fake data:

```bash
npm run serve -- fix-footer   # or a PR's number; with neither, the checkout it's run in
npm run serve -- fix-footer --stop
```

It serves the branch's worktree, and makes one under `tmp/worktrees/` if
the branch has none. With no branch, it serves the checkout it's run in,
the main one too.

It runs `next dev` in the checkout with the fixture settings, so edits show
as they're saved, and the clock running. The database is a fresh one, with
the test MPs and the fake data, where admin@pauseai.uk has every
permission. Its `next dev` builds into `.next-serve`, a folder of its own
(`NEXT_DIST_DIR`, `next.config.ts`), so it runs beside your own dev server
and beside a storyboard review in the same checkout.

In front of `next dev` is a proxy on this machine's network address. It's
there because the session cookie is `Secure`, and a browser drops such a
cookie over plain http from anywhere but localhost. The proxy strips
`Secure`, and tells `next dev` each request came to localhost.

The first link it prints serves every organisation's public pages and
PauseAI UK's staff pages, as a deploy preview does. Each other
organisation has a link of its own, on a port of its own, printed as "As
aitreaty.now, at …": a second proxy that asks `next dev` to answer as that
organisation's address (`FIXTURE_HOST_HEADER`, `docs/code-structure.md`,
"Organisations"). So AI Treaty Now's link has the march as its home page,
and its staff pages at `/staff`, where the dev login's admin@pauseai.uk
opens every part it has. The links share their cookies, as they differ
only by port, so a login at one is a login at the other.

Once the site is up, the script opens the link in Playwright's Firefox
(`npm run browsers`), logs in with the dev login, then prints
the link. It keeps running until stopped.

Each checkout has its own ports, so branches can be served side by side.

Don't run two plain `next dev`s in one checkout, such as a second beside
the one you're using. Both write `.next/dev`, each overwriting the other's
Server Action IDs, and actions in the browser fail with "An unexpected
response was received from the server". To try a page while one runs,
serve the checkout as above, or use the storyboard's build
(`docs/testing.md`, "The storyboard") or another worktree.

## Tests

The commands, and the rules for new code, are in [testing.md](testing.md).
What they need from your machine:

- **Database tests** need a Postgres: the one `TEST_DATABASE_URL` or your
  `PG*` variables name, or else the checkout's own, which the tests start
  ("Tell the site and the tests where it is", above). `npm run db:own`
  starts that one by hand and prints the variables that reach it. Each test
  file copies its own database from a migrated template, made once for the
  run, and drops it afterwards.
- **The storyboard** builds and starts the site itself on the checkout's
  own port, unless this checkout's build is already running there
  (`docs/testing.md`, "Commands", says how the port is chosen). Your dev
  server, on 3000, is left alone.

  To skip rebuilding each run, start the build's server yourself, as
  `playwright.config.ts` does for its `webServer`, and leave it running:

  ```bash
  node scripts/serve-fixture.mjs
  # ...and in another terminal:
  npm run test:storyboard
  ```

  After a change to the code, the next run stops it, and Playwright builds
  and serves the code as it is (`scripts/fixture-server.mjs`).

  Each of the storyboard's flows gets its own database, copied from a
  template on the same server as the tests'. So the build's own database is
  only for requests that carry no flow's cookie.

## How fast a page loads

To see what a change does to a page's load on a phone's connection, set the
versions side by side:

```bash
npm run measure -- origin/main HEAD                         # the home page, before and after
npm run measure -- --path /donate before=origin/main after=HEAD
npm run measure -- live=https://pauseai.uk                  # a site that's up, as it stands
```

Each version is a commit, so commit what you want measured, or the address
of a site that's up. A commit is built on fixture data in main's checkout,
one at a time, and loaded in Chromium with nothing cached, on a phone and a
desktop, on Chrome DevTools' "Slow 4G" and "Fast 4G". It prints when the
page first paints, when its images show, when its buttons work and when it
has loaded, each the median of five loads, with what was fetched. The
tables are also written to a page in `tmp/measure/`, with a filmstrip of
each version's load. The header of `scripts/measure-page.mjs` says what
each figure is and lists the options.

Things to know:

- **Nothing reaches another site** during the loads that count, so a
  measurement is never a visit in Google Analytics. A stand-in on this
  machine answers for Google and for pauseai.info's joining form, with a
  copy of each of their files that it fetched once and keeps in
  `tmp/measure/replay/` (`scripts/measure-replay.mjs`). Delete the folder
  to fetch them afresh.
- **A build on this machine isn't Netlify.** The figures compare versions
  with each other. The live site is served over HTTP/2 from Netlify's CDN,
  where a browser asks for everything at once and the server chooses the
  order; `next start` speaks HTTP/1.1, where the browser queues requests
  itself. `--http2` puts HTTP/2 in front of each build
  (`scripts/measure-http2.mjs`), which is nearer. A second visit depends on
  the CDN's cache headers, which no local build shows: measure the live
  site's address for those. A deploy preview is behind Netlify's login, so
  it can't be measured from here.
- **Chromium only.** Firefox and Safari can't be slowed down this way.

What keeps the home page fast on a slow connection, to keep in mind when
changing it:

- **The hero's photos** are files served as they are, AVIF with a WebP for
  old browsers, not through the image service. After adding or changing
  one, `npm run data:hero-photos` makes its copies and its preview
  (`lib/content/pauseai-uk/hero-photos.ts`).
- **Each row's photos are fetched in the order a visitor meets them**
  (`wantedWhen` in `HomeHero.tsx`), and each one's place holds a blur of it
  until it arrives.
- **No photo is preloaded that a lazy `<img>` shows.** Safari fetches a
  preloaded image a second time for an `<img loading="lazy">`. So the one
  photo the page preloads has no lazy showing, and the photos a wide window
  opens on are fetched by a hidden `<picture>` instead (`WIDE_OPENS_ON` in
  `HomeHero.tsx`).
- **While the page loads, only what its first screen needs is fetched.** An
  inline script puts `data-loading` on `<html>` until the page's load event
  (`app/(sites)/pauseai-uk/(site)/_components/whileLoading.ts`), and styles hold back the
  images further down while it's there. A browser left to itself fetches a
  CSS background at once, and any lazy image within a couple of screens. A
  new image below the first screen should wait the same way, if its place
  keeps its size without it.
- **A page's styles are in its HTML, and are only its own**
  (`inlineCss` and `cssChunking` in `next.config.ts`), so the first paint
  doesn't wait on a second request.
- **The joining form** starts once the page has loaded, or the reader is
  nearly at it (`OnboardingFormEmbed.tsx`).

## Centring a person's photo

The People page crops each photo to a square. `imageStyle` in `lib/content/pauseai-uk/people.ts` sets which part shows, as a
`background-position`. A script can find the face and set it for you:

```bash
npm run data:story-image-detect-faces -- --dry-run Jane-Doe-Stories.jpg  # prints the position
npm run data:story-image-detect-faces -- Jane-Doe-Stories.jpg            # writes it to people.ts
```

Name the file in `public/pauseai-uk/images/people/` that the person's `imageSrc`
names. Always name one: with no file, the script resets every person's
position, including ones set by hand.

The script centres the face, so you may still want to tweak the result by
hand to show more of the head. It runs Google's BlazeFace model with
TensorFlow.js, which are dev dependencies only.

## When something goes wrong

| Problem                                                   | Fix                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NETLIFY_DB_URL is not set`                               | Copy `.env.example` to `.env.local` ("Postgres", above).                                                                                                                                                                                                                           |
| `psql: command not found`                                 | Install the Postgres client, and make sure it's on your path.                                                                                                                                                                                                                      |
| `connection to server ... failed` or `Connection refused` | Postgres isn't running (`docker compose up -d`), or `NETLIFY_DB_URL`, `TEST_DATABASE_URL` or `PGHOST` points to the wrong place ("Postgres", above).                                                                                                                               |
| `role "..." does not exist`                               | Create a superuser for yourself (`createuser --superuser`), or set `PGUSER`.                                                                                                                                                                                                       |
| `permission denied to create database`                    | Your Postgres user needs `CREATEDB`: `alter user <you> createdb;`.                                                                                                                                                                                                                 |
| `relation "letters" does not exist`                       | The database is older than a migration: `npm run db:migrate` ("Postgres", above).                                                                                                                                                                                                  |
| ZZ99ZZ says no MP found                                   | The database has no test MP. Set `TEST_MP_EMAIL` and run `npm run db:reset`, or run Parliament's import.                                                                                                                                                                           |
| The test MP shows "No email found for your MP."           | The test MP was added without an email. Set `TEST_MP_EMAIL` and run `npm run db:reset`.                                                                                                                                                                                            |
| Sending says it failed                                    | The letter couldn't be kept in the database. The dev server's terminal says why.                                                                                                                                                                                                   |
| An email didn't arrive                                    | The server log says what happened to each email: sent through Postmark, with its MessageID, or written to which outbox file. The dev server doesn't send without a real token: with none, or Postmark's test token `POSTMARK_API_TEST`, it writes the email to the outbox instead. |
| Letters to a real MP are refused                          | Expected: outside production, letters go only to the test MP.                                                                                                                                                                                                                      |
| `Executable doesn't exist` from Playwright                | `npm run browsers`.                                                                                                                                                                                                                                                                |

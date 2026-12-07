# Local development

How to set up and run everything on your own machine: the site, the
database, Email your MP, the staff interface, and the tests. The README has
the short version, and `.env.example` lists the environment variables.

## 1. What you need

- **Node 24**, at 24.22.1 or later. It's the version in `.nvmrc`, which
  Netlify and CI use too. `npm install` refuses anything else (`engines` in
  `package.json`, with `engine-strict` in `.npmrc`).
- **Docker**, to run Postgres 18 from `docker-compose.yml`. That matches
  production: Netlify Database runs PostgreSQL 18, and CI uses 18 too. You
  can use a Postgres 18 installed natively instead (below).
- **`psql`**, Postgres's command-line tool, on your path. The scripts use it
  to make databases and apply migrations.
- **Chromium and Firefox for Playwright**, for the browser tests and serving
  a branch: `npm run browsers`. It leaves alone the browsers already in
  Playwright's cache (`~/.cache/ms-playwright`), which every checkout and
  container shares: a plain `npx playwright install` deletes those that no
  installation it can see needs, so a checkout at another path, in another
  container, loses its browsers.

You don't need the Netlify CLI. The site runs with plain `npm run dev`.

## 2. Install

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
4. prints the ports its storyboard will use.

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

## 3. Postgres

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
variables, or find a local server's socket by themselves, in
`/var/run/postgresql` (Linux) or `/tmp` (Mac). The Postgres user must be
able to create databases, as every test file makes its own.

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
- with `DATA_FIXTURES=1`, adds fake data (`tests/fixtures/staff-data.sql`,
  then the site's own linking makes the supporters, then
  `staff-data-linked.sql`) to every table, so every staff page has something on it and the home
  page's dashboard has a number in each tile. The file's own comments say
  what each part is for, and its dates are relative to when it runs. It
  holds:
  - the fixture services' people, events and politicians, under their own
    IDs, so an import writes the same rows rather than doubling them;
  - made-up supporters, letters in every state with their replies and
    bounces, statuses, and every job's runs;
  - staff accounts beside the migration's admin: jo@pauseai.uk (the
    supporters permission, and a kept session), and
    samuel.whitlock@pauseai.uk and policy@pauseai.uk (no permissions).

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

A database made before `db:migrate` existed has no `schema_migrations`
table, so the first time, say which migration it's up to:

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
  would fail to deploy (below).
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

## 4. Run the site

There are two ways to run it: with fake outside services, or with real ones.

### With fake outside services (start here)

```bash
npm run dev
```

The example `.env.local` sets `DATA_FIXTURES=1`. With it, every call to an
outside service gets a canned answer from its fake in
`lib/server/fixtures/fakes/`. Nothing leaves your machine, and
you need no keys. Leave a service's keys blank: a real key set in
`.env.local` changes nothing, as the call still gets the canned answer.
Where the code checks for a key before calling a service at all, as for
WhatsApp, a fixture build stands in the fake's own, so the pages behave as
if the service were set up. Without `DATA_FIXTURES`, a blank key means the
service is off, as on a deploy preview.

| Service           | What the fixture does                                                                                                                                                                                                                                                                                                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Luma              | A few made-up events and guests, a test's own events, guests and contacts too, and the guests a form adds (`lib/server/fixtures/flow-luma.ts`), and every event's guest counts (1,234 going)                                                                                                                                                                                  |
| postcodes.io      | Places a few postcodes and towns, and knows the constituency of two: SW1A 1AA (Cities of London and Westminster) and M1 1AE (Manchester Central). Any other postcode is "not found". The test postcodes never ask it.                                                                                                                                                         |
| The bodies' lists | Each body's members (`lib/server/fixtures/politician-lists.ts`): three MPs and a Lord with only the Lords' shared inbox, from Parliament; an MSP, a member of the Senedd and an MLA; why a member left, from Parliament's Members API; the MSP's and the Senedd member's genders, from Wikidata; and ControlAI's statement, linking to five of them                           |
| Turnstile         | Accepts every token                                                                                                                                                                                                                                                                                                                                                           |
| Postmark          | Accepts every email, without needing a token, and writes each one to a mail file (`.eml`) in `OUTBOX_DIR`, or `tmp/outbox/` in the dev server.                                                                                                                                                                                                                                |
| Google (Gmail)    | Connects any account with no consent screen, naming it from its address (policy@ is "Policy"); sends nothing, writing each email to the outbox as Postmark's fake does; reads an empty mailbox, but for the letters inbox (`LETTERS_INBOX`), which keeps what it sends, and any account's mail a test writes to `LETTERS_INBOX_DIR` (`lib/server/fixtures/letters-inbox.ts`). |
| WhatsApp          | Our number, +44 7700 900000, with a messaging limit of 250 a day; takes every text and template sent for approval, writing each to the outbox as a text file (`.txt`): a text's template and the fields filled in, or a template's words, footer and button; approves nothing itself, as approval comes by webhook (`lib/server/fixtures/whatsapp.ts`).                       |

#### Send a letter to the test MP

1. Open http://localhost:3000/campaigns.
2. Enter any name, and postcode `ZZ99ZZ`. The page for writing the letter
   opens, to Testy McTestface MP.
3. Fill in an email and an address, then go to the preview, and send it
   from there. Without its keys, Turnstile isn't needed.
4. The letter is sent. It's the newest `.eml` file in `tmp/outbox/`, with
   its PDFs attached. Open it in a mail app or a text editor.

Once you've logged in with the `supporters` permission, `/staff/supporters/campaigns`
shows the letter, on its campaign's page.

The other test postcodes show other cases. Outside production, the form
lists the test postcodes under its postcode field.

- ZZ99ZS finds an MP who has already signed, so the letter to the PM moves
  on to the bill. Look it up to see a campaign's page move on to the next.
- ZZ99ZN finds an MP with no email, so there's no letter to write.
- ZZ99ZB, on the bill's page, finds an MP who signed ControlAI's letter
  backing the bill.

#### Write to a real MP

Outside production, letters can only go to the test MP. That's checked
when the letter is sent, so locally you can look real MPs up but not send
to them. That's on purpose.

With fixtures, the fake data from `npm run db:reset` has the fixture
politicians, so postcode `SW1A 1AA` finds Polly Placeholder.

#### Log in to the staff interface

Open http://localhost:3000/staff/login. In a fixture build the login card
has a hatched purple box under it, the dev login. Each of its buttons signs
you in at once, with no email. There's a button for:

- each account. admin@pauseai.uk is the one every database starts with,
  and `db:reset` gives it the supporters permission as well as admin. The
  fake data adds jo@pauseai.uk, samuel.whitlock@pauseai.uk and
  policy@pauseai.uk.
- the letters inbox (`LETTERS_INBOX`).
- nobody@pauseai.uk, which has no account until you log in as it.

The dev login exists only with `DATA_FIXTURES=1`. Its route is a 404
anywhere else.

To go through the real login instead, press the card's button. The fixture
build's Google comes straight back as staff@pauseai.uk, or as the address in
the `fixture_google_account` cookie, if the browser has one, as the storyboard
sets it. Any pauseai.uk address can log in, and gets an account with no
permissions the first time. An admin gives it permissions on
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

#### Serving a branch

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

Once the site is up, the script opens the link in Playwright's Firefox
(`npm run browsers`), logs in with the dev login, then prints
the link. It keeps running until stopped.

Each checkout has its own ports, so branches can be served side by side.

Nor run two `next dev`s in one checkout, such as a second beside the one
you're using: both write `.next/dev`, each overwriting the other's Server
Action IDs, and actions in the browser fail with "An unexpected response
was received from the server". To try a page while one runs, use the
storyboard's build (`docs/testing.md`, "The storyboard") or another
worktree.

#### How fast a page loads

To see what a change does to a page's load on a phone's connection, set the
versions side by side:

```bash
npm run measure -- origin/main HEAD                         # the home page, before and after
npm run measure -- --path /donate before=origin/main after=HEAD
npm run measure -- --viewport phone --network slow-4g origin/main HEAD
npm run measure -- --images '[data-marquee-track="hero"] img' origin/main HEAD
npm run measure -- live=https://pauseai.uk                  # a site that's up, as it stands
npm run measure -- --http2 origin/main HEAD                 # each build over HTTP/2, as Netlify serves
```

Each version is a commit, so commit what you want measured, or the address
of a site that's up. A commit is built on fixture data in main's checkout,
one at a time, and loaded in Chromium with nothing cached, on a phone and a
desktop, on Chrome DevTools' "Slow 4G" and "Fast 4G". It prints, for each:

| Figure        | What it is                                                                |
| ------------- | ------------------------------------------------------------------------- |
| First paint   | The first text or picture on screen                                       |
| First image   | The first of the images in the window to show at all                      |
| Last image    | When every image in the window shows in full, after any fade              |
| Largest paint | The browser's Largest Contentful Paint                                    |
| Buttons work  | When the page's scripts have started, so a tap on the menu does something |
| Page loaded   | When the last thing the page fetched arrived                              |
| Requests, KB  | Everything fetched, by kind, and what came from other sites               |

Each is the median of five loads (`--runs`). `--images` picks the images
"first image" and "last image" time, every `<img>` by default. The tables
are also written to a page in `tmp/measure/`, with a filmstrip of each
version's load, and every run as JSON.

Things to know:

- **Nothing reaches another site** during the loads that count, so a
  measurement is never a visit in Google Analytics. A stand-in on this
  machine answers for Google and for pauseai.info's joining form, with a
  copy of each of their files that it fetched once and keeps in
  `tmp/measure/replay/` (`scripts/measure-replay.mjs`). Their scripts still
  weigh on the connection what they weigh for a visitor. Delete the folder
  to fetch them afresh.
- **It waits for the machine to go quiet** before each load, and runs a
  load again if the machine was busy during it, so other work only makes it
  slower.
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
  (`lib/content/hero-photos.ts`).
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
  (`app/(site)/_components/whileLoading.ts`), and styles hold back the
  images further down while it's there. A browser left to itself fetches a
  CSS background at once, and any lazy image within a couple of screens. A
  new image below the first screen should wait the same way, if its place
  keeps its size without it.
- **A page's styles are in its HTML, and are only its own**
  (`inlineCss` and `cssChunking` in `next.config.ts`), so the first paint
  doesn't wait on a second request.
- **The joining form** starts once the page has loaded, or the reader is
  nearly at it (`OnboardingFormEmbed.tsx`).

### With real outside services

Delete `DATA_FIXTURES` from `.env.local`, and fill in the keys you need. Each is explained there. Things to know:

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
- **Staff login.** The link is emailed through Postmark, so with the test
  token it never arrives. Use fixtures to log in, or a real server token and
  your own pauseai.uk address.
- **Global's CiviCRM.** Its chapter contacts API, at
  `https://crm.pauseai.info/`, is specified in
  [a document in PauseAI/pauseai-civicrm](https://github.com/PauseAI/pauseai-civicrm/blob/main/docs/chapter-contacts-api.md).
  That repo is private, so an agent can't read the spec: ask someone with access to
  paste it. The hourly CiviCRM import reads its `get` with the UK chapter's
  key, `CIVICRM_CHAPTER_KEY`, in Netlify, and sends our opt-outs to its
  `updateSubscriptions`; each broadcast's copies are checked with its
  `checkSuppression` just before they go. Cloudflare Access sits in front of
  the CRM, so every call also carries our service token for it, as
  `CIVICRM_ACCESS_CLIENT_ID` and `CIVICRM_ACCESS_CLIENT_SECRET` (in Netlify
  beside the key, and in Psono as "CRM API: pauseai-uk"), and follows no
  redirect; without both, no call is made. How the token is used is in
  [a document in the same private repo](https://github.com/PauseAI/pauseai-civicrm/blob/main/docs/api-access-tokens.md).
  Without the key, fixture builds answer from
  `lib/server/fixtures/civicrm-contacts.json`.
- **WhatsApp.** Texts to supporters go by Meta's WhatsApp Cloud API
  (`lib/server/outside-services/whatsapp.server.ts`), with four settings, set in
  Netlify for production alone, so a deploy preview can't send from the real
  number: `WHATSAPP_TOKEN`, the permanent access token; `WHATSAPP_ACCOUNT_ID`,
  the WhatsApp account's ID, from the App Dashboard's API Setup panel, which
  our number is read from; and `WHATSAPP_APP_SECRET`, the Meta app's secret,
  from its basic settings, which signs the webhook; and `WHATSAPP_APP_ID`,
  the Meta app's ID, from its basic settings too, which a text's picture is
  uploaded through for WhatsApp's approval of its template. Without them, nothing
  sends a text, but for a fixture build, the dev server's too, which uses
  the fake's keys and needs none. The webhook is `/api/whatsapp`: in the App Dashboard, the
  use case's "Configure Webhooks" takes its callback URL and the verify
  token `WHATSAPP_APP_SECRET=… npm run whatsapp:verify-token` prints, and
  subscribes it to the `messages`, `user_preferences`,
  `message_template_status_update`, `template_category_update`,
  `phone_number_quality_update`, `message_template_quality_update` and
  `account_update` fields. The app must be published (Live), and subscribed
  to our WhatsApp account, which the webhook settings don't do: in the
  [Graph API Explorer](https://developers.facebook.com/tools/explorer/), with
  the app chosen, `POST /<WHATSAPP_ACCOUNT_ID>/subscribed_apps`, and
  `GET` on the same path lists the app once it's done
  ([Meta's guide](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/set-up-webhooks)).
  Without it, the dashboard's "Test" button still reaches the webhook, but
  WhatsApp sends nothing real: no receipts, replies or stops. Fixture
  builds talk to a fake (`lib/server/fixtures/whatsapp.ts`), and the
  storyboard posts its webhooks itself, signed with the fixture's secret.

### The march sign-up and Luma

The march sign-up adds each person who registers to a Luma event as a
guest. It shows how many Luma has approved beside the hero's button and in
the form's corner. It needs `LUMA_API_KEY`, from the calendar that owns the
event (Luma Plus).

The event is `MARCH_EVENT_ID` in `lib/events/march.server.ts`, the next
march's, and `MARCH_FORM` beside it is the form its sign-ups are kept as.
A new march needs both changed, its facts in `lib/content/march.ts`, a page
of its own, and a migration that allows its form. That's the
event's API ID (`evt-…`). To find one, open the event's manage page on
Luma: the ID is in the address (`luma.com/event/manage/evt-…`). The live
site registers people for the march's event. Other deploys register them
for the test event beside it, but every deploy counts the march's own.
When registering fails, the server log says why.

The count is Luma's, cached for a minute. The page is rendered with it, and
an open page asks `/api/march/signups` again each minute. When Luma can't
say, the page shows no count.

To try it end to end, register with a real address. Luma drops addresses
at throwaway mail services without saying so: it answers that none were
skipped, but never adds them (mail.tm and Guerrilla Mail, tried in
October 2026).

## 5. Things that run on a schedule, or from outside

None of these run under `npm run dev` by themselves. Call them by hand.

**The scheduled jobs.** On Netlify, the background function in `netlify/functions/run-job-background/`
calls these routes, started by each job's scheduled function or its button. Locally, a job's button runs it in the
site itself, and a call by hand, with `CRON_SECRET=dev` in `.env.local`, runs it as its schedule would:

```bash
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/import-parliament   # MPs and peers from Parliament's list
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/import-controlai    # ControlAI's letter's signatories
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/import-luma         # the Luma import; with fixtures, the fixture calendar
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/tidy-logs           # deletes what the import and audit logs no longer keep, and empty drafts
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/send-mailings       # sends what the letters inbox has queued, then starts the mailings due and sends for a few seconds
curl -X POST -H "Authorization: Bearer dev" localhost:3000/api/cron/read-gmail          # reads the connected Gmail accounts for replies and bounces, and relays the letters inbox's
```

What each does, and when it runs on Netlify, is in "Deploying" below.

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

**Luma's webhook.** Set `LUMA_WEBHOOK_SECRET=whsec_dev`, then post a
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

**Centring a person's photo.** The People page crops each photo to a
square. `imageStyle` in `lib/content/people.ts` sets which part shows, as a
`background-position`. A script can find the face and set it for you:

```bash
npm run data:story-image-detect-faces -- --dry-run Jane-Doe-Stories.jpg  # prints the position
npm run data:story-image-detect-faces -- Jane-Doe-Stories.jpg            # writes it to people.ts
```

Name the file in `public/images/people/` that the person's `imageSrc`
names. Always name one: with no file, the script resets every person's
position, including ones set by hand.

The script centres the face, so you may still want to tweak the result by
hand to show more of the head. It runs Google's BlazeFace model with
TensorFlow.js, which are dev dependencies only.

## 6. Tests

The commands, and the rules for new code, are in [testing.md](testing.md).
What they need from your machine:

- **Database tests** need Postgres reachable: `TEST_DATABASE_URL`, or your
  `PG*` variables, or the local socket (section 3). Each test file copies
  its own database from a migrated template, made once for the run, and
  drops it afterwards.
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
  template on the test server (`TEST_DATABASE_URL`, or your local
  Postgres). So the build's own database is only for requests that carry no
  flow's cookie.

## 7. When something goes wrong

| Problem                                                   | Fix                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NETLIFY_DB_URL is not set`                               | Copy `.env.example` to `.env.local` (section 3).                                                                                                                                                                                                                                   |
| `psql: command not found`                                 | Install the Postgres client, and make sure it's on your path.                                                                                                                                                                                                                      |
| `connection to server ... failed` or `Connection refused` | Postgres isn't running (`docker compose up -d`), or `NETLIFY_DB_URL`, `TEST_DATABASE_URL` or `PGHOST` points to the wrong place (section 3).                                                                                                                                       |
| `role "..." does not exist`                               | Create a superuser for yourself (`createuser --superuser`), or set `PGUSER`.                                                                                                                                                                                                       |
| `permission denied to create database`                    | Your Postgres user needs `CREATEDB`: `alter user <you> createdb;`.                                                                                                                                                                                                                 |
| `relation "letters" does not exist`                       | The database is older than a migration: `npm run db:migrate` (section 3).                                                                                                                                                                                                          |
| ZZ99ZZ says no MP found                                   | The database has no test MP. Set `TEST_MP_EMAIL` and run `npm run db:reset`, or run Parliament's import.                                                                                                                                                                           |
| The test MP shows "No email found for your MP."           | The test MP was added without an email. Set `TEST_MP_EMAIL` and run `npm run db:reset`.                                                                                                                                                                                            |
| Sending says it failed                                    | Without `DATA_FIXTURES`, check `POSTMARK_SERVER_TOKEN`.                                                                                                                                                                                                                            |
| An email didn't arrive                                    | The server log says what happened to each email: sent through Postmark, with its MessageID, or written to which outbox file. The dev server doesn't send without a real token: with none, or Postmark's test token `POSTMARK_API_TEST`, it writes the email to the outbox instead. |
| Letters to a real MP are refused                          | Expected: outside production, letters go only to the test MP.                                                                                                                                                                                                                      |
| `Executable doesn't exist` from Playwright                | `npm run browsers`.                                                                                                                                                                                                                                                                |

## 8. Deploying

Netlify deploys the site, configured in `netlify.toml`. Pushing to `main`
deploys the live site, and pull requests get previews. Netlify applies the
migrations in `netlify/database/migrations/` on deploy.

- **The server's log**, whatever the site's route handlers, actions and
  jobs write, is in Netlify under Cloud compute → Functions →
  `___netlify-server-handler`, not under Logs & metrics
  ([Netlify's docs](https://docs.netlify.com/build/functions/logs)).
- **A request's address** on the live site can have Netlify's host,
  `main--pauseaiuk.netlify.app`, rather than `pauseai.uk`, so don't compare
  `request.url`'s host with the public one.
- **Each deploy preview has a database branch** of its own, which lasts
  until the preview is deleted, and Netlify deletes previews only after
  30 or 90 days. Netlify allows only so many branches, and past that a
  preview's deploy fails with a 500 from `createSiteDatabaseBranch`.
  Deleting closed PRs' previews frees their branches. Netlify's API can do
  that with a personal access token, though its database branch API refuses
  tokens ("must be performed from the Netlify dashboard"). Such a token
  reaches the whole account, so it never goes into GitHub or CI.
- **A preview's database starts as a copy of production's**, with every
  migration production has applied. A branch that left main before main
  merged a migration lacks that file, so its preview fails to deploy with
  `migration "…" has been removed after being applied`, even if it changes
  no migration. Rebase it onto `origin/main`. CI and the pre-push hook say
  so (`scripts/migration-order.mjs`).

A Worker in `backup/` backs the database up to Cloudflare every night. It's
deployed on its own (`backup/README.md`).

Set up outside the code:

- **Settings:** every environment variable is in [.env.example](../.env.example), with what it's for. Netlify needs the same ones, except those the file marks as local only, and `NETLIFY_DB_URL`, which it sets itself.
- **Postmark:** a server, with:
  - two sending domains, each with DKIM, Return-Path and DMARC. `notify.pauseai.uk` sends the site's own email, such as forwarded replies and staff emails. `letters.pauseai.uk` is the inbound domain, with its MX pointing at `inbound.postmarkapp.com`. The letters sent before the letters inbox went from it, and replies to them come to it.
  - `pauseai.uk` itself, verified with DKIM and Return-Path, which email broadcasts go from (`hello@pauseai.uk`, or a staff member's address).
  - two message streams: `outbound`, the transactional stream, which every email but a broadcast's copies goes on; and `broadcast`, a broadcast stream, for the copies of broadcasts to supporters (both `STREAMS` in `lib/server/outside-services/postmark.server.ts`), set to "Manage unsubscribes on your own" (its Settings tab), as each copy carries its own link and `List-Unsubscribe` headers ([managing your own unsubscribe process](https://postmarkapp.com/support/article/1300-managing-your-own-unsubscribe-process)). Postmark's support has to enable that option for the account first.
  - webhooks that carry basic auth in the URL, e.g. `https://postmark:<password>@pauseai.uk/api/postmark/bounce`. On each stream, Bounce and Spam complaint go to `/api/postmark/bounce`, and on the broadcast stream Delivery does too. Inbound goes to `/api/postmark/inbound`.
- **hello@pauseai.uk:** a staff account with its Gmail connected on `/staff/me`, so the read of Gmail every 5 minutes keeps the replies to the broadcasts it sends.
- **Spam rate:** Google Postmaster Tools for pauseai.uk, and DMARC reports (`rua=`), to see the spam rate, which Google wants below 0.1% (https://support.google.com/a/answer/81126).
- **Luma's webhook:** in Luma, open the PauseAI UK calendar, then Settings → Developer → Webhooks.
  1. Add a webhook for `https://pauseai.uk/api/luma/webhook`, with the event types Calendar Person Unsubscribed and Calendar Person Subscribed.
  2. Put its secret (`whsec_…`) into Netlify as `LUMA_WEBHOOK_SECRET`.
  3. Check it works. Unsubscribe a staff address from the calendar's emails, and look for its row in `opt_outs`. Then follow the calendar again. The next full pass over the contacts sets the row's `resubscribed_at`, as Luma's webhook doesn't say when someone comes back ([domain concepts](domain-concepts.md#opt-outs)).

  Luma retries a delivery that isn't answered 2xx three more times, after 1, 2 and 4 minutes. It only sends unsubscribes that happen after the webhook exists.

- **Gmail and logging in:** the PauseAI UK Google Cloud project, under the organisation of PauseAI's Google Workspace. That Workspace's primary domain is pauseai.info, and pauseai.uk is in it too. A Workspace has only one organisation (https://cloud.google.com/resource-manager/docs/creating-managing-organization). The project needs:
  - the Gmail API turned on;
  - the Internal user type (Google Auth Platform → Audience), so any account in the Workspace can log in or grant access and Google doesn't review the app (https://support.google.com/cloud/answer/15549945). That's pauseai.info's accounts too, so the site lets in only pauseai.uk addresses itself;
  - the scopes `gmail.send`, `gmail.readonly` and `userinfo.profile`, which the app asks for when an account connects. The last is for the account's name, used when its address sends as none of its own. Logging in asks for `openid`, `email` and `profile`, for the address and the name kept on the staff account, which need no setting up;
  - a web application OAuth client whose redirect URIs are `https://pauseai.uk/staff/api/gmail/callback` and `https://pauseai.uk/staff/api/google/callback`.

  The client's ID and secret go into Netlify as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. `GMAIL_TOKEN_KEY` is 32 random bytes in base64. Previews have other addresses, so Gmail can be connected only on the live site.

  Google sends people back only to the redirect URIs listed, exactly, so a preview's login goes through the live site, which passes it back signed (`lib/accounts/google-login.server.ts`). `GOOGLE_LOGIN_SIGNING_KEY`, set in Netlify for production alone, is the private half of the ML-DSA-44 key that signs it, PKCS #8 in base64; the public half is in `lib/accounts/live-login-key.ts`. ML-DSA is post-quantum, and the NSA advises moving off EdDSA and 256-bit elliptic curves (https://words.filippo.io/nsa-advisory/). To make a new pair, run `node -e 'const k=require("crypto").generateKeyPairSync("ml-dsa-44");console.log(k.privateKey.export({type:"pkcs8",format:"der"}).toString("base64"));console.log(k.publicKey.export({type:"spki",format:"der"}).toString("base64"))'`: the first line goes into Netlify, the second into that file. The live site passes a login on only to an address ending `--pauseaiuk.netlify.app`, so a local build that isn't a fixture build logs in with a link printed in its terminal instead ("Log in to the staff interface", above).

  The replies read from Gmail are kept in Netlify Blobs, in the `letter-replies` store, which needs no setting. The nightly backup archives them, with every other message kept there, using `BACKUP_SECRET`. That secret goes into Netlify, and into the Worker as `SITE_BACKUP_SECRET` (`backup/README.md`).

- **The letters inbox:** a Gmail account of PauseAI UK's Workspace at pauseai.uk, which supporters' letters to MPs go from (`docs/domain-concepts.md`, "Letters through the letters inbox"). It's used for nothing else. To set it up:
  1. Put its address into Netlify as `LETTERS_INBOX`. It goes nowhere in the repo, which is public.
  2. Give it a staff account (`/staff/admin/accounts`).
  3. Log in as it, and connect its Gmail on `/staff/me`. There it also asks for `gmail.modify`, to label and trash its mail.

  Until it's connected, letters are kept and wait in the queue. From when it has its staff account, each read of Gmail records that it isn't connected, as it does for `POLICY_INBOX`.

- **Notifications:** what needs a person is emailed to the staff it's for, by who deals with what (`docs/domain-concepts.md`, "Notifications"), so there's nothing to set.
- **Staff accounts:** every database starts with one account, `admin@pauseai.uk`, with the admin permission. Anyone else at pauseai.uk gets an account with no permissions on their first login, or an admin adds them on `/staff/admin/accounts`, where permissions are set. What an account opens depends on its permissions:
  - with none, the ordinary pages;
  - with supporters, the supporter pages too;
  - with admin, the accounts page, the audit log and the sent emails too.

  Give admin to at least one other person, as the last admin can't be removed. An erasure request is handled as `docs/data-protection.md` says.

- **A new database:** from `/staff/admin/scheduled-jobs`, run each body's import. Until Parliament's has run, Email your MP finds no MPs.

  The Luma import fills the supporter pages over its first few runs, and links every letter already written. Run it from `/staff/admin/scheduled-jobs` too, to watch it.

### The scheduled jobs

Each is a Netlify scheduled function in `netlify/functions/` that starts the background function that runs every job, which calls the job's route under `/api/cron/`, for up to 15 minutes (`docs/code-structure.md`, "Scheduled jobs"), and each has a page under `/staff/admin/scheduled-jobs` with its runs and a button (`docs/domain-concepts.md`, "Imports"). Times here are UTC, as the schedules are; the staff pages give them in London, an hour later in summer.

| Job                                          | When                                  | Needs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `import-parliament`, MPs and peers           | 06:21 daily                           | Nothing. Two requests to Parliament's Members Data Platform, one a House, and one to its Members API for each member who has left; Wikidata, for which MPs are Sir or Dame. Relinking the one-off emails follows, reading the quotes of old messages from Netlify Blobs for up to 8 seconds a run, as it does after each body's import.                                                                                                                                                                      |
| `import-scottish-parliament`, MSPs           | 06:22 daily                           | Nothing. Nine lists from the Scottish Parliament's open data; TheyWorkForYou's people data and Wikidata, for which members are Sir or Dame, and a new member's gender                                                                                                                                                                                                                                                                                                                                        |
| `import-senedd`, members of the Senedd       | 06:23 daily                           | Nothing. The Senedd refuses some clients' own User-Agents with a 403, so the site sends its own. Wikidata, for which members are Sir or Dame, and a new member's gender                                                                                                                                                                                                                                                                                                                                      |
| `import-ni-assembly`, MLAs                   | 06:24 daily                           | Nothing. Wikidata, for which members are Sir or Dame                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `import-controlai`, the letter's signatories | 06:25 daily                           | Nothing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `import-controlai-statement`, its supporters | 06:26 daily                           | Nothing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `tidy-logs`                                  | 06:27 daily                           | Nothing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `import-edm`, the EDM's signers              | 06:28 daily                           | Nothing. One request to Parliament's API for motions                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `import-press`, the press survey             | 06:29 daily                           | `ANTHROPIC_API_KEY`, else it sends staff the finds its patterns pick, unjudged. It asks Claude Haiku about each find, and Claude Sonnet, once, about each news site it hasn't met (`press_sources`). It reads the rest of the finds call after call, for up to 12 minutes, stopping when a call reads none, as when Google blocks it. It searches Google News once a day, from where it last reached, and the week before that again, for pieces Google adds late; the first search runs from 1 October 2026 |
| `import-luma`                                | every 5 minutes, from 2 past the hour | `LUMA_API_KEY`. The first copy of the calendar takes a few runs; after that each run reads what's changed ("Supporters" in `docs/domain-concepts.md`).                                                                                                                                                                                                                                                                                                                                                       |
| `read-gmail`                                 | every 5 minutes                       | The connected Gmail accounts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `send-mailings`                              | 3, 18, 33 and 48 past every hour      | The connected Gmail accounts. It sends call after call while there's more, for up to 12 minutes, in the background function, which credit-based plans have (https://docs.netlify.com/build/functions/background-functions/). Staff choose times between 06:00 and midnight in London, but it starts a mailing due at any hour.                                                                                                                                                                               |
| `import-civicrm`                             | 49 past every hour                    | `CIVICRM_CHAPTER_KEY`, our UK chapter's key to Global's chapter contacts API, and the Access token beside it. A run reads every UK chapter contact, a page of 500 at a time.                                                                                                                                                                                                                                                                                                                                 |

The database sleeps after five minutes without a query, and is billed while it's awake: about 10 credits an hour at its smallest. The 5-minute jobs keep it awake all day.

### The health checks

UptimeRobot asks the site whether it's doing its work, and posts in Discord when it isn't. Each monitor asks one address, which answers 200 when every check in its group is good and 503 when any is bad (`lib/oversight/health.ts`, `app/api/health/`). Anyone can load an address, and its page says what each check found: job names, times and limits, never an error's words, a name or an email address. `/api/health` alone lists every group.

A check only reads the database, so a monitor costs a few small queries. With the database down every check fails, so every monitor goes red. A technical monitor going red means something is broken. A product monitor going red means something has stopped happening, which may be a fault or may be a quiet week, so it means "have a look".

| Monitor's name               | Address, after `https://pauseai.uk`       | Bad when                                                                                                                                                                                                                     |
| ---------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Technical: database and jobs | `/api/health/technical/database-and-jobs` | The database doesn't answer; or a scheduled job is late, or has gone wrong at three scheduled times in a row                                                                                                                 |
| Technical: sending           | `/api/health/technical/sending`           | The three newest emails the site tried to send all failed; or fewer than half of the texts handed to WhatsApp between 2 hours and 3 days ago were delivered; or a letter to a politician that can be sent has waited 3 hours |
| Product: sign-ups            | `/api/health/product/sign-ups`            | No new person from CiviCRM for a day; or no new sign-up to an event on Luma for a day                                                                                                                                        |
| Product: letters written     | `/api/health/product/letters-written`     | No supporter has written to a politician for 4 days                                                                                                                                                                          |
| Product: replies             | `/api/health/product/replies`             | No politician has replied to a supporter's letter for 3 days; or a mailing or a broadcast sent days ago has had nothing back                                                                                                 |

The rules in full, each with its numbers as constants in `lib/oversight/health.ts`:

- **A job is late** when its next run was due and hasn't happened, after 15 minutes for a job that runs every 5, 45 minutes for `send-mailings`, 2 hours for `import-civicrm` and 3 hours for a nightly one. A job that has never run isn't late.
- **A job has gone wrong** when it failed or recorded a problem at three scheduled times in a row. One bad run is routine, and staff get its email. Runs within a minute of each other count once. The read of Gmail records a problem on every run while the letters inbox or the policy inbox has a staff account and no Gmail connected, so one Google has disconnected turns this red after 15 minutes. The Luma import records a problem on every run while Luma keeps failing to register someone a form signed up, so that turns it red after 15 minutes too, for up to 3 days after they signed up, when it stops trying (`RETRY_REGISTERING_FOR`). To clear it sooner, register them on Luma by hand.
- **Email sending** leaves out an email refused for a blocked address, which was never tried.
- **WhatsApp sending** needs 50 texts in its time to say anything. It also goes red if WhatsApp stops telling the site what was delivered.
- **The letters queue** is bad when the oldest supporter's letter that the letters inbox can send has waited 3 hours (`LETTERS_LATE_HOURS`), as the queue runs every 15 minutes. A letter whose politician's address is blocked waits for staff, so it doesn't count. It goes red while the letters inbox's Gmail is disconnected, at Google's daily limit, or failing.
- **Replies to supporters' letters** counts any reply from a politician's side, an automatic one too, as it came by the same route. It goes red in a recess.
- **Replies to mailings** is bad when a mailing went to 20 or more politicians, its first letter was sent 3 to 14 days ago, and no politician has replied to any of its letters. An automatic reply isn't one.
- **Replies to broadcasts** is bad when a broadcast went to 200 or more people on WhatsApp, or 2,000 or more by email, its first copy was sent 2 to 14 days ago, and nothing has come back: no reply, automatic reply or reaction. To check whether it's a real fault, reply to the broadcast from your own phone or inbox. If the monitor goes green, replies are being collected.

To set a monitor up in UptimeRobot, add an HTTP monitor with the name and address in the table, and the Discord channel as its alert contact. The monitors point only at the live site: scheduled jobs don't run on a deploy preview, so its jobs are always late.

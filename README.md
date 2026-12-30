# PauseAI UK website

The [pauseai.uk](https://pauseai.uk) website. It's built with Next.js 16 and React 19, keeps its data in Postgres, and is deployed to Netlify.

## Features

- **Public site:** who we are, people's stories, local groups and affinity groups (parents, teachers), blog (each post a file in `lib/content/pauseai-uk/blog/`, with an Atom feed, `/blog/feed.xml`), press, jobs, governance, donations, research.
- **Events:** from our Luma calendar, on `/events`, the home page and each group's page.
- **March sign-up:** `/march` redirects to the page of the next march, `/demonstrations/march-to-freeze-ai-mar-27`. Registering there adds the person to the march's Luma event, and the page shows how many have registered. The march before it keeps its page as a record, without the form.
- **PauseCon UK 2027:** `/pausecon-uk-2027`, the conference's page and its sign-up, which registers a person on Luma for each day they choose and takes their request for a bed.
- **Open letters:** `/cambridge/open-letter`, PauseAI Cambridge's letter to the University, which people sign with a university email address, and the crowd of those who have.
- **March to Freeze AI:** the march's site, [marchtofreeze.ai](https://marchtofreeze.ai). This app serves it too, as a site of its own (`lib/site-hosts.ts`). Its form keeps each sign-up as one of March to Freeze AI's own supporters, apart from PauseAI UK's.
- **Briefings:** `/campaigns/briefings`, from the Campaigns menu. Weekly AI news briefings, each a file in `lib/content/pauseai-uk/briefings/` and laid out as its designer's A4 briefing (`docs/briefings-and-marches.md`, "The weekly briefings"). They have an Atom feed of their own, `/campaigns/briefings/feed.xml`.
- **Email your MP:** `/campaigns`. A person finds their MP by postcode, then edits and sends a campaign letter. The letter goes from the letters inbox, a Gmail account of ours, under a proxy address, so the MP never sees the sender's own address. The MP's replies are relayed to the sender, and the sender's answers are relayed back. Staff see the whole thread.
- **Contact preferences:** `/contact-preferences`, where anyone sees and changes what we send them. Each copy of a broadcast links to it.
- **WhatsApp community:** `/whatsapp`, where a person asks to join, in a chat with our WhatsApp number.
- **Volunteer tools:** collateral maker and QR codes (`/tools`), with a QR code generator at marchtofreeze.ai too (`/tools/qr`); live results of activity days (`/trackers`).
- **Staff interface:** `/staff`, in four sections:
  - Supporters: the supporters, campaigns and their letters and replies, broadcasts by email and WhatsApp, blocked email addresses, imports of sign-ups, and the WhatsApp waiting room.
  - Politicians: the politicians and what they've signed, asks, mailings, one-off emails with them, and addresses to fix.
  - Outreach: our events and who on staff owns each, conferences, and press coverage.
  - Admin: the scheduled jobs, sent emails, the audit log, errors on the site, the organisation's keys to outside services and staff accounts.
- **Component gallery:** `/gallery`, fixture builds only.

What each is made of is in [docs/concepts/domain-concepts.md](docs/concepts/domain-concepts.md) and the docs beside it.

## Run it locally

With Node 24, Docker and `psql`:

```bash
npm install
docker compose up -d         # Postgres for the site and the tests
cp .env.example .env.local   # set TEST_MP_EMAIL to your email, and GMAIL_TOKEN_KEY to the output of `openssl rand -base64 32`
npm run db:reset             # makes the database, with the test MPs and plenty of fake data to look at
npm run dev                  # http://localhost:3000, with every outside service faked
```

Try Email your MP with postcode ZZ99ZZ; the letter lands in `tmp/outbox/`. The rest, including tests and real services, is in [docs/development.md](docs/development.md).

## Docs

- [docs/concepts/domain-concepts.md](docs/concepts/domain-concepts.md): the concepts the features are built from, and how to extend them. It has politicians, asks and campaigns, and says which doc has each of the rest:
  - [docs/concepts/letters.md](docs/concepts/letters.md): letters and mailings to politicians, one-off emails, and how email is sent
  - [docs/concepts/broadcasts.md](docs/concepts/broadcasts.md): broadcasts to supporters, and the WhatsApp waiting room
  - [docs/concepts/supporters.md](docs/concepts/supporters.md): supporters, and the forms and imports they come from
  - [docs/concepts/consent.md](docs/concepts/consent.md): whether we may contact someone, opt-outs, and CiviCRM
  - [docs/concepts/events.md](docs/concepts/events.md): events, their owners and conferences
  - [docs/concepts/staff-and-jobs.md](docs/concepts/staff-and-jobs.md): staff accounts, notifications, the audit log, the jobs and errors
- [docs/development.md](docs/development.md): setting up local development in full
- [docs/operations.md](docs/operations.md): deploying, what's set up outside the code, the scheduled jobs and the health checks
- [docs/global-kpi-report.md](docs/global-kpi-report.md): answering PauseAI Global's quarterly KPI form, with the queries for its numbers
- [docs/code-structure.md](docs/code-structure.md): how the code is laid out, and where new code goes
- [docs/code-rules.md](docs/code-rules.md): the rules for writing code, each read before writing that kind of code: imports, pages, errors, organisations, kinds of a thing, comments and more
- [docs/database.md](docs/database.md): the rules for SQL, each organisation's rows, and how fast a query has to be
- [docs/briefings-and-marches.md](docs/briefings-and-marches.md): how the weekly briefings and the march sign-up are built, and their rules of their own
- [docs/testing.md](docs/testing.md): how it's tested, and the checks a change has to pass
- [docs/storyboard.md](docs/storyboard.md): the storyboard that pictures every flow, and the rules for writing one
- [docs/data-protection.md](docs/data-protection.md): what personal data the site holds, why, and how it's erased
- [docs/style-guide.md](docs/style-guide.md): design, where to find every component, and how styles are written
- [docs/staff-pages.md](docs/staff-pages.md): how the staff pages are laid out, from the same few pieces
- [docs/march-links.md](docs/march-links.md): the tracked links to the march sign-up, and its analytics events
- [backup/README.md](backup/README.md): the nightly database backup to Cloudflare, and restoring one
- [plans/](plans/): plans for work in progress, deleted when done
- [investments/](investments/README.md): the work that would make the code easier to change or the site safer to run, with the friction logged against each item
- [AGENTS.md](AGENTS.md): the rules for working here, written for coding agents

## Deployment

The site is on Netlify. Pushing to `main` deploys the live site, and each pull request gets a preview. The database is backed up nightly to Cloudflare ([backup/README.md](backup/README.md)). What has to be set up outside the code is in [docs/operations.md](docs/operations.md), "Deploying".

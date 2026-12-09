# Organisations

The site serves one organisation today, PauseAI UK. AI Treaty Now, on
aitreaty.now, is a second, soon a legal organisation of its own, and
Germany, Sweden and others may follow: five or ten in all. Each gets its
own public site, staff pages, supporters and broadcasts, from this one
app and this one database, with nothing crossing between them.

The first need is this week: the March for an AI Treaty's form, which
keeps nothing today, keeps who signs up, and AI Treaty Now's staff can
see them. Then its supporters, with those imported from its CiviCRM, and
broadcasts to them by email. Texts by SMS come last.

## What people notice

|                         | Today                                                    | New                                                                                                        |
| ----------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| The march's form        | says registering isn't open, and keeps nothing           | keeps the sign-up as AI Treaty Now's, behind Turnstile                                                     |
| Staff pages             | at pauseai.uk/staff only                                 | each organisation's at its own address: aitreaty.now/staff shows AI Treaty Now's and nothing else          |
| Logging in              | a @pauseai.uk Google account                             | an account at the organisation's own domain; someone working for two has an account at each                |
| How staff pages look    | PauseAI UK's orange and logo                             | the same pages, in each organisation's colour and with its logo                                            |
| What an organisation has | every part of the staff pages                           | the parts it uses: AI Treaty Now starts with sign-ups, then supporters and email broadcasts, later SMS     |
| Admin's pages           | one list each of accounts, changes, errors, jobs, emails | each organisation sees its own; an error that is no one organisation's shows to all                        |
| A scheduled job         | runs once                                                | runs once for each organisation that uses it, each with its own keys, one's failure not stopping another's |
| Keys to outside services | Netlify's environment variables                         | an organisation's own (Postmark, CiviCRM, SMS) typed into its settings page, kept encrypted                |

PauseAI UK's staff and supporters should notice nothing but the last two
rows.

## Organisation is the word

An organisation is who owns the data, sends the messages and has the
staff. A country is a setting of one: it picks its politicians' import,
how a phone number is read, and which ways of texting make sense.

The list is in code, `lib/organisations.ts`, as each one needs a deploy
anyway: its addresses, its look, the parts it uses, its country, and
which keys each part needs. Each has a number that never changes, so a
name can.

```ts
{ id: 1, name: "PauseAI UK", hosts: ["pauseai.uk", "www.pauseai.uk"], country: "GB", staffDomain: "pauseai.uk", parts: "all" }
{ id: 2, name: "AI Treaty Now", hosts: ["aitreaty.now", "www.aitreaty.now"], country: "US", staffDomain: "aitreaty.now", parts: ["sign-ups"] }
```

Which organisation a request is for comes from its address, as
`lib/site-hosts.ts` works out today. A job's run and a webhook's call
each name theirs.

## The tables

One set of tables. Every table gains `organisation_id`, and Postgres
itself keeps each organisation to its own rows (row-level security). The
only tables without it are looked-up facts nobody edits: `postcode_places`
and `named_places`. Politicians and press are each organisation's own.

```sql
CREATE TABLE organisations (id smallint PRIMARY KEY);  -- 1, 2: the numbers in lib/organisations.ts, and nothing else
CREATE ROLE site_queries NOLOGIN NOBYPASSRLS;           -- what the site's queries run as

ALTER TABLE supporters ADD COLUMN organisation_id smallint NOT NULL DEFAULT 1 REFERENCES organisations;
ALTER TABLE supporters ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON supporters
  USING (organisation_id = current_setting('app.organisation')::smallint)
  WITH CHECK (organisation_id = current_setting('app.organisation')::smallint);
```

The same three statements for each table, written by one loop. The
default of 1 makes every row there today PauseAI UK's, and is dropped
once the code sets it.

| `supporters`                 | Today    | After                     |
| ---------------------------- | -------- | ------------------------- |
| a row                        | `id` 812 | `id` 812, organisation 1  |
| Jane signs the march's form  | none     | `id` 9001, organisation 2 |
| Jane also joins PauseAI UK   | none     | `id` 9002, organisation 1 |

Jane is two supporters who know nothing of each other. Stopping one
organisation's emails doesn't stop the other's.

What changes with the column:

- A table that hangs off another (`broadcast_messages` off `mailings`)
  has the column too, and its foreign key is on both
  (`organisation_id, mailing_id`), so a copy can't belong to another
  organisation's broadcast.
- A unique key on something typed or an outside service's (a staff
  email, an address opted out, a campaign's slug, a Luma ID) becomes
  unique within an organisation.
- The views run as whoever asks (`security_invoker`), so the policies
  apply through them. `supporters_list`, a materialised view, can have
  no policy, so the site reads it through a view that keeps to the
  organisation.
- `errors_seen` alone lets `organisation_id` be null, for an error that
  is no one organisation's, which every organisation sees.

Each organisation's keys are rows of a new table, encrypted with one key
from the environment, as each staff member's Gmail token is today:

```sql
CREATE TABLE organisation_keys (
  organisation_id smallint NOT NULL REFERENCES organisations,
  service text NOT NULL,        -- 'postmark', 'civicrm', 'luma', …
  secret bytea NOT NULL,        -- encrypted
  set_by text NOT NULL,
  set_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organisation_id, service)
);
```

What every organisation shares stays in the environment: the database,
Google's login, Anthropic, the schedule's secret.

Not stored: an organisation's name, addresses, look, parts and country,
which are code.

## How the site keeps to one organisation

`lib/server/db.server.ts` is the only file that connects to the database.
Every query it sends is a transaction that first sets the organisation
and switches to `site_queries`:

```sql
BEGIN; SET LOCAL app.organisation = '2'; SET LOCAL ROLE site_queries;
```

It throws if it doesn't know the organisation. The few queries outside
any organisation (a postcode's place) go through a function of their own
name, so each can be seen.

Checks, in CI:

- every table has the column and its policy, or is on the list of
  looked-up tables: asked of Postgres's own catalogue, so a new table
  fails until it's placed;
- `organisations` holds exactly the numbers in the code;
- only `db.server.ts` imports the driver, and nothing it exports reaches
  the database without the setup.

A migration runs as the owner, which no policy holds, so one that copies
rows is read by eye for which organisation's they are.

## What was tried on Netlify

Three throwaway previews, each closed.

| Question                                                             | Found                                                                                                           |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Does the site's role skip policies?                                  | Yes (`netlifydb_owner` has BYPASSRLS), so the switch of role is needed                                          |
| Can a migration make a role that doesn't, and the site switch to it? | Yes, through the pooler, inside a transaction. The policy held, and nothing was left set afterwards             |
| What does it cost with `pg`?                                         | Two more trips to the database a query: one lookup 1.8ms, not 0.65ms                                            |
| And with `postgres`, the three sent together?                        | One trip: 0.75ms, with prepared statements on. A query's first use on a connection takes one more trip          |
| Do the two drivers give back the same values?                        | Yes, but an interval (an object, a string) and an error's fields (`constraint`, `constraint_name`)              |
| A schema for each organisation instead?                              | Works, but each migration would run once per organisation over ten copies of every table. Not taken             |

## The code's shape

**Public sites.** Each organisation's pages in a folder of its own, out
of the top level, with its content and pictures the same way:

```
app/(sites)/(pauseai-uk)/     today's (site), (tools) and PauseAI UK's (march) pages
app/(sites)/(ai-treaty)/      today's (march)/(treaty)
lib/content/<organisation>/   public/images/<organisation>/
```

What two sites share (the marches' sections) stays in shared components.

**The look.** `styles/tokens.css` keeps the sizes, spacing and type scale
every page uses. Each organisation has a theme: its colours, fonts and
logo. Its public pages are designed freely on that. The staff pages are
one design for all, taking only the theme's colour and logo.

**Parts an organisation uses.** The staff features there are today
(`docs/code-structure.md`, "Feature folders") become what an
organisation's `parts` picks from. One list decides its sidebar, what
its permissions offer, which jobs run for it, which webhooks it answers
and which keys its settings page asks for. A part an organisation
doesn't use is a 404 at its address, as `requireStaff()` refuses it.

**Texts.** "Text" means WhatsApp throughout `lib/broadcasts/` today. It
becomes a way of sending that WhatsApp and SMS each fill in: send one,
read a reply, record a stop, say what a number can take. What they share
is written once: who it's for, consent, the schedule, replies and our
answers. What only one has stays its own: WhatsApp's templates and their
approval, SMS's length and its STOP words.

## The phases

Each is its own pull request or several. 0 and 1 don't depend on each
other.

| Phase                                    | What it does                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0. The driver                            | `db.server.ts` moves from `pg` to `postgres`, with prepared statements, and nothing else changes. Then a measure of production's real queries.                                                                                                                                                                           |
| 1. The form, this week                   | `lib/organisations.ts` and the `organisations` table. The march's form keeps sign-ups, behind Turnstile, in a holding table that nothing of PauseAI UK's reads. Staff accounts belong to an organisation; aitreaty.now/staff has a login and one page, the sign-ups. Every other staff page is a 404 there.              |
| 2. The code's shape                      | The sites' folders, the themes, and the parts, with no change to what anyone sees but the staff pages' colour and logo.                                                                                                                                                                                                  |
| 3. Organisations in the database         | The column and policy on every table, the role, the checks, a run of each job per organisation, each organisation's Admin pages, and its keys and settings page. The holding table's sign-ups become AI Treaty Now's form entries and supporters, and it's dropped.                                                       |
| 4. AI Treaty Now's supporters and emails | Its Supporters part, the import from its CiviCRM, and broadcasts by email through Gmail, with its own unsubscribe and preferences pages and its privacy policy.                                                                                                                                                         |
| 5. Texts as a way of sending             | WhatsApp moved behind it, PauseAI UK's texts working as before.                                                                                                                                                                                                                                                          |
| 6. SMS                                   | SMS as a second way, for AI Treaty Now.                                                                                                                                                                                                                                                                                  |

Phase 1 uses a holding table because the form entries are read by 23
files and over a dozen views, all of them PauseAI UK's until phase 3. A sign-up
kept there this week can't reach any of them.

```sql
CREATE TABLE held_signups (       -- phase 1 to phase 3 only
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organisation_id smallint NOT NULL REFERENCES organisations,
  created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL, email text NOT NULL, phone text, city text, postcode text,
  contact_consent boolean NOT NULL
);
ALTER TABLE staff_accounts ADD COLUMN organisation_id smallint NOT NULL DEFAULT 1 REFERENCES organisations;
-- its key becomes (organisation_id, email), and the @pauseai.uk check one of the organisation's own domain
```

## Personal data

AI Treaty Now becomes a controller of its own sign-ups from phase 1, with
this site as where they're kept. Before the form opens it needs a
privacy policy to link to. `docs/data-protection.md` gains each
organisation as a controller, with what it holds. Erasing a supporter
erases them from one organisation: the same person at another is asked
for there.

## Open questions

Each has what the plan assumes until it's answered.

Q1. Will anything ever cross between organisations? Assumed: no.

Q2. Does someone who works for two organisations have an account at
each? Assumed: yes, at each one's own domain.

Q3. Whose Google Workspace are aitreaty.now's accounts in: PauseAI UK's
for now, as a second domain, or its own from the start? Phase 1's staff
page can't be used until one such account exists. Assumed: PauseAI UK's
first, its own later, with the login taking each organisation's domain
either way.

Q4. Does AI Treaty Now send its emails through Gmail alone at first, with
Postmark later? Assumed: yes.

Q5. In phase 1, is keeping the sign-up, with Turnstile and a page for
staff, enough, or does the person get an email too? Assumed: enough.

Q6. Does the US need the form's tick box at all, and do texts need one of
their own with their own words? The form has one box for email and text.

Q7. Does the march have a Luma event the form adds people to? Assumed:
no, the sign-up is only kept here.

Q8. What sends SMS? Not looked into yet.

Q9. Netlify's functions may hold only 4 KB of environment variables. Not
checked, and not needed if each organisation's keys are in the database.

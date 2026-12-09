# Organisations

The site serves one organisation today, PauseAI UK. AI Treaty Now
(aitreaty.now) is the second, and will soon be a separate legal
organisation. Germany, Sweden and others may follow, up to about ten.

Each organisation gets its own public site, staff pages, supporters and
broadcasts. They all run from this one app and one database, and no
organisation can see another's data.

The first piece is needed this week. The March for an AI Treaty's form
keeps nothing today. It has to keep each sign-up, and AI Treaty Now's
staff have to be able to see them. After that come AI Treaty Now's
supporters, an import from its CiviCRM, and email broadcasts. SMS comes
last.

## What people notice

|                          | Today                                                    | New                                                                                                             |
| ------------------------ | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| The march's form         | says registering isn't open, and keeps nothing           | keeps the sign-up for AI Treaty Now, behind Turnstile                                                           |
| Staff pages              | at pauseai.uk/staff only                                 | each organisation has its own, so aitreaty.now/staff shows only AI Treaty Now's data                            |
| Logging in               | a @pauseai.uk Google account                             | a Google account at the organisation's own domain. Someone who works for two organisations has two accounts     |
| How staff pages look     | PauseAI UK's orange and logo                             | the same pages in each organisation's colour, with its logo                                                     |
| Parts of the staff pages | every organisation would have all of them                | each organisation has only the parts it uses. AI Treaty Now starts with sign-ups                                |
| Admin's pages            | one list each of accounts, changes, errors, jobs, emails | each organisation sees only its own. An error that belongs to no organisation is shown to all of them           |
| A scheduled job          | runs once                                                | runs once for each organisation that uses it, with that organisation's keys. One failing doesn't stop the others |
| Keys to outside services | Netlify's environment variables                          | each organisation's own keys (Postmark, CiviCRM, SMS) are entered on its settings page and kept encrypted       |

PauseAI UK's staff see no change except in the last two rows.

## Organisations and countries

An organisation owns its data, sends its messages and has its own staff.
A country is a setting of an organisation. It decides which import of
politicians it uses, how phone numbers are read, and which ways of
texting it can use.

The list of organisations is in code, in `lib/organisations.ts`. Adding
an organisation needs a deploy anyway, for its addresses and its look.
Each entry has an id that never changes, so an organisation can be
renamed without touching the database.

```ts
{ id: 1, name: "PauseAI UK", hosts: ["pauseai.uk", "www.pauseai.uk"], country: "GB", staffDomain: "pauseai.uk", parts: "all" }
{ id: 2, name: "AI Treaty Now", hosts: ["aitreaty.now", "www.aitreaty.now"], country: "US", staffDomain: "aitreaty.now", parts: ["sign-ups"] }
```

A request's organisation comes from the address it was made to, which
`lib/site-hosts.ts` already works out. A scheduled job's run and a
webhook's call each carry their organisation's id.

## Database tables

There is one set of tables. Every table gains an `organisation_id`
column, and Postgres's row-level security limits each query to one
organisation's rows.

Two tables don't get the column: `postcode_places` and `named_places`.
They hold looked-up facts that nobody edits. Politicians and press
coverage belong to an organisation like everything else.

```sql
CREATE TABLE organisations (id smallint PRIMARY KEY);  -- the ids in lib/organisations.ts
CREATE ROLE site_queries NOLOGIN NOBYPASSRLS;           -- the role the site's queries run as

ALTER TABLE supporters ADD COLUMN organisation_id smallint NOT NULL DEFAULT 1 REFERENCES organisations;
ALTER TABLE supporters ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON supporters
  USING (organisation_id = current_setting('app.organisation')::smallint)
  WITH CHECK (organisation_id = current_setting('app.organisation')::smallint);
```

One loop in the migration runs these three statements for each table.
The default of 1 gives every existing row to PauseAI UK. It's dropped
once the code sets the column itself.

| `supporters`                | Today    | After                     |
| --------------------------- | -------- | ------------------------- |
| an existing row             | `id` 812 | `id` 812, organisation 1  |
| Jane signs the march's form | none     | `id` 9001, organisation 2 |
| Jane also joins PauseAI UK  | none     | `id` 9002, organisation 1 |

Jane is two separate supporters. If she unsubscribes from one
organisation's emails, the other's still reach her.

Other changes that come with the column:

- A table that belongs to another table also has the column. For
  example, `broadcast_messages` belongs to `mailings`. Its foreign key
  covers both columns (`organisation_id, mailing_id`), so a message can't
  point at another organisation's broadcast.
- A unique key on a value someone types, or on an outside service's id,
  becomes unique within an organisation. Examples are a staff email, an
  opted-out address, a campaign's slug and a Luma id.
- Each view is set to `security_invoker`, so the policies apply to
  queries made through it.
- `supporters_list` is a materialised view, and Postgres can't put a
  policy on one. The site reads it through an ordinary view that filters
  by organisation. This hasn't been tested on Netlify yet.
- `errors_seen` is the only table where `organisation_id` can be null. A
  null means the error belongs to no organisation, and every
  organisation sees it.

Each organisation's keys are rows in a new table. They're encrypted with
one key from the environment, the same way each staff member's Gmail
token is today.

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

Keys that every organisation shares stay in the environment: the
database's address, Google's login, Anthropic and the schedule's secret.

An organisation's name, addresses, look, parts and country aren't stored
in the database. They're in the code.

## How queries are limited to one organisation

`lib/server/db.server.ts` is the only file that connects to the database.
It sends every query inside a transaction that starts with:

```sql
BEGIN; SET LOCAL app.organisation = '2'; SET LOCAL ROLE site_queries;
```

The first setting tells the policies which organisation the query is
for. The second switches to a role that the policies apply to. If the
code doesn't know the organisation, `db.server.ts` throws before sending
anything.

A few queries belong to no organisation, such as looking up a postcode's
place. They go through a separately named function, so each one can be
found and listed.

CI checks:

- Every table has the column and a policy, or is on the list of looked-up
  tables. The check reads Postgres's own catalogue, so a new table fails
  it until someone gives it the column or adds it to the list.
- The `organisations` table holds exactly the ids in the code.
- Only `db.server.ts` imports the database driver, and none of its
  exported functions can query without the opening statements above.

Migrations aren't covered. They run as the database's owner, which the
policies don't apply to. A migration that copies rows has to be reviewed
by a person for which organisation each row belongs to.

## Tests on Netlify

Three throwaway deploy previews answered these. All three are closed.

| Question                                                              | Result                                                                                                              |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Do policies apply to the site's own role?                             | No. `netlifydb_owner` has BYPASSRLS, so the site has to switch role                                                 |
| Can a migration create a role they apply to, and the site switch to it? | Yes, inside a transaction, through Netlify's pooler. The policy worked and nothing stayed set after the transaction |
| What does that cost with the `pg` driver?                             | Two extra trips to the database per query. One lookup took 1.8ms, up from 0.65ms                                    |
| What does it cost with the `postgres` driver?                         | Almost nothing. It sends the three statements in one trip: 0.75ms. It needs prepared statements turned on           |
| Is the first use of a query slower with `postgres`?                   | Yes, by one trip, once per connection                                                                               |
| Do the two drivers return the same values?                            | Yes, except intervals (`pg` gives an object, `postgres` a string) and the names of an error's fields                |
| Would a Postgres schema per organisation work instead?                | Yes, but every migration would run once per organisation, across up to ten copies of each table. Not chosen         |

## Code layout

### Public sites

Each organisation's public pages move into a folder of their own, below
the top level of `app/`. Its content and pictures are arranged the same
way.

```
app/(sites)/(pauseai-uk)/     today's (site), (tools) and PauseAI UK's (march) pages
app/(sites)/(ai-treaty)/      today's (march)/(treaty)
lib/content/<organisation>/
public/images/<organisation>/
```

Components that two sites use, such as the marches' sections, stay in
shared folders.

### Design

`styles/tokens.css` keeps the sizes, spacing and type scale that every
page uses. Each organisation has a theme, which is its colours, fonts
and logo.

- An organisation's public pages can look entirely different from
  another's.
- The staff pages have one design for every organisation. They take only
  the accent colour and logo from the theme.

### Parts

The staff features that exist today (`docs/code-structure.md`, "Feature
folders") become the parts an organisation can turn on. An organisation's
list of parts decides:

- what's in its sidebar;
- which permissions its staff can be given;
- which scheduled jobs run for it;
- which webhooks it accepts;
- which keys its settings page asks for.

`requireStaff()` refuses a page in a part the organisation doesn't have,
so that page is a 404 at its address.

### Texts

In `lib/broadcasts/` today, a text broadcast always means WhatsApp. The
code changes so that a text is sent through one of several providers,
and WhatsApp and SMS are each one provider.

- A provider sends a message, reads a reply, records that someone has
  stopped, and says what a phone number can receive.
- Code that doesn't depend on the provider is written once: who a
  broadcast is for, consent, scheduling, replies and staff's answers.
- Code that only one provider needs stays with that provider. For
  WhatsApp that's templates and their approval. For SMS it's message
  length and STOP keywords.

## Phases

Each phase is one or more pull requests. Phases 0 and 1 don't depend on
each other.

| Phase                                    | What it does                                                                                                                                                                                                                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Database driver                       | `db.server.ts` moves from `pg` to `postgres`, with prepared statements on. Nothing else changes. Afterwards, measure real query times in production.                                                                                                                                      |
| 1. The form, this week                   | Adds `lib/organisations.ts` and the `organisations` table. The march's form keeps sign-ups, behind Turnstile, in a temporary table. Staff accounts belong to an organisation. aitreaty.now/staff has a login and one page, listing the sign-ups. Every other staff page is a 404 there.  |
| 2. Code layout                           | The sites' folders, the themes and the parts. Nobody sees a change except the colour and logo on staff pages.                                                                                                                                                                             |
| 3. Organisations in the database         | The column and policy on every table, the role and the CI checks. Jobs run per organisation. Each organisation has its own Admin pages, keys and settings page. The sign-ups in the temporary table become AI Treaty Now's form entries and supporters, and the temporary table is dropped. |
| 4. AI Treaty Now's supporters and emails | Its Supporters part, the import from its CiviCRM, and email broadcasts through Gmail. Its own unsubscribe and preferences pages, and its privacy policy.                                                                                                                                  |
| 5. Text providers                        | WhatsApp becomes one provider. PauseAI UK's texts work as before.                                                                                                                                                                                                                         |
| 6. SMS                                   | SMS is added as a second provider, for AI Treaty Now.                                                                                                                                                                                                                                     |

### Why phase 1 has a temporary table

Form entries are read by 23 files and over a dozen views, and all of
them treat every row as PauseAI UK's until phase 3. If AI Treaty Now's
sign-ups went into `form_entries` this week, they could show up among
PauseAI UK's supporters. A separate table that none of that code reads
avoids this.

```sql
CREATE TABLE held_signups (       -- exists from phase 1 to phase 3
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organisation_id smallint NOT NULL REFERENCES organisations,
  created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL, email text NOT NULL, phone text, city text, postcode text,
  contact_consent boolean NOT NULL
);

ALTER TABLE staff_accounts ADD COLUMN organisation_id smallint NOT NULL DEFAULT 1 REFERENCES organisations;
-- Its primary key becomes (organisation_id, email).
-- Its check that an email ends @pauseai.uk becomes a check against the organisation's own domain.
```

For the same reason, phase 1 makes every staff page on aitreaty.now a
404 except the login and the sign-ups page. Until phase 3, an AI Treaty
Now login that reached the Supporters page would see PauseAI UK's
supporters.

## Personal data

From phase 1, AI Treaty Now is the controller of its own sign-ups, and
this site stores them for it.

- The form needs a privacy policy to link to before it opens.
- `docs/data-protection.md` gains a section for each organisation as a
  controller, listing what it holds.
- Erasing a supporter erases them from one organisation. If the same
  person is a supporter of another organisation, they ask that
  organisation separately.

## Open questions

Each question gives what the plan assumes until it's answered.

Q1. Will anything ever need to be shared between organisations? The plan
assumes not.

Q2. Does someone who works for two organisations have a separate account
at each? The plan assumes yes, at each organisation's own domain.

Q3. Which Google Workspace holds aitreaty.now's accounts? It could be
added to PauseAI UK's as a second domain for now, or have its own from
the start. The plan assumes PauseAI UK's first and its own later. The
login accepts each organisation's domain either way. Phase 1's staff
page can't be used until one aitreaty.now account exists.

Q4. Does AI Treaty Now send email through Gmail only at first, with
Postmark added later? The plan assumes yes.

Q5. In phase 1, is it enough to keep the sign-up and show it to staff,
or should the person get a confirmation email too? The plan assumes no
email.

Q6. Does a US form need a consent tick box at all? If it does, do texts
need a separate box with their own wording? The form has one box
covering email and text.

Q7. Does the march have a Luma event that the form should add people to?
The plan assumes not, so the sign-up is only kept on this site.

Q8. Which service sends SMS? Not looked into yet.

Q9. Netlify may limit a function's environment variables to 4 KB in
total. This hasn't been checked. It doesn't matter if each organisation's
keys are in the database.

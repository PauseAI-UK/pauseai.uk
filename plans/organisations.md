# Organisations

The site serves one organisation today, PauseAI UK. AI Treaty Now (aitreaty.now) is the second. The same people run both for now. In the US, AI Treaty Now is fiscally sponsored by Nightingale Action, and uses its legal name, address and tax number. Germany, Sweden and others may follow, up to about ten.

Each organisation gets its own public site, staff pages, supporters and broadcasts. They all run from this one app and one database, and no organisation's staff pages show another's data.

AI Treaty Now needs three things, in this order:

1. The March for an AI Treaty's form keeps each sign-up, where its staff can see them. Today it keeps nothing. This is wanted next week.
2. Its supporters are imported from CiviCRM, and it sends them email broadcasts.
3. It sends texts by SMS.

## What people notice

| | Today | New |
| --- | --- | --- |
| The march's form | says registering isn't open, and keeps nothing | keeps the sign-up and adds the person to the march's Luma event |
| Staff pages | at pauseai.uk/staff only | also at aitreaty.now/staff, showing only AI Treaty Now's data |
| Logging in | a @pauseai.uk Google account | the same account at either address |
| Permissions | one list for each person | a list for each person at each organisation, set on that organisation's Accounts page |
| How staff pages look | PauseAI UK's orange and logo | each organisation's colour and logo, on the same pages |
| Parts of the staff pages | all of them | only the parts an organisation uses. AI Treaty Now starts with Supporters' People |
| Admin's pages | one list each of changes, errors, jobs and emails | each organisation sees its own. An error that belongs to no organisation is shown to all |
| A scheduled job | runs once | runs once for each organisation that uses it. One failing doesn't stop the others |
| Keys to outside services | in Netlify's environment | pasted into each organisation's Keys page, and kept encrypted |

PauseAI UK's staff see no change except in the last two rows.

## The list of organisations

An organisation owns its data, sends its messages and has its staff. The list is in code, in `lib/organisations.ts`:

```ts
{ id: 1, name: "PauseAI UK", slug: "pauseai-uk", origin: "https://pauseai.uk", otherHosts: ["www.pauseai.uk"], country: "GB", timeZone: "Europe/London", staffDomains: ["pauseai.uk"], parts: "all" }
{ id: 2, name: "AI Treaty Now", slug: "ai-treaty-now", origin: "https://aitreaty.now", otherHosts: ["www.aitreaty.now"], country: "US", timeZone: "America/Los_Angeles", staffDomains: ["pauseai.uk"], parts: ["supporters/people", "admin/accounts", "admin/keys", "admin/scheduled-jobs"] }
```

- `id` never changes, so an organisation can be renamed without touching the database.
- `origin` is its primary address. The code redirects a request to one of its `otherHosts` to the same page there. Netlify only does that for pauseai.uk.
- `country` decides how a phone number is read, how dates are written, how places are looked up, and what the site has to ask of people ("What differs by country").
- `timeZone` is the zone its staff pages' times are in ("Dates and times").
- `staffDomains` are the email domains whose Google accounts can log in to its staff pages.
- `parts` are the sections and parts of the staff pages it has ("Parts").
- `jobs` are the scheduled jobs that run for it, named one by one. Its entry in the code has them, as it has `newStaff` and its logo.
- `slug` names its accent in the stylesheet, and its folders of pages, content and pictures ("Code layout").

A request's organisation comes from the address it was made to, which `lib/site-hosts.ts` already works out. A scheduled job's run and a webhook's call each carry their organisation's id.

**No code asks which organisation it's running for.** It asks whether the organisation has a part, or reads one of its settings. The dashboard shows the politicians' tile to any organisation that has Politicians. A new organisation needs only its entry in the list. A check fails on code outside `lib/organisations.ts` that compares an organisation's id or name.

## Database

### The column and its policy

Every table gains an `org_id` column, and Postgres's row-level security limits each query to one organisation's rows. The three exceptions are `organisations` itself and the two tables that hold staff's logins, `staff_accounts` and `staff_sessions` ("Staff accounts"). Politicians, press coverage and the looked-up places (`postcode_places`, `named_places`) all belong to an organisation.

```sql
CREATE TABLE organisations (id smallint PRIMARY KEY);  -- the ids in lib/organisations.ts
CREATE ROLE site_queries NOLOGIN NOBYPASSRLS;           -- the role the site's queries run as

ALTER TABLE supporters ADD COLUMN org_id smallint NOT NULL DEFAULT 1 REFERENCES organisations;
ALTER TABLE supporters ALTER COLUMN org_id SET DEFAULT current_setting('app.org')::smallint;
ALTER TABLE supporters ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON supporters
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);
```

One loop in the migration runs these for each table, named in a list rather than found from the catalogue. The first default gives every existing row to PauseAI UK. The second fills in the transaction's organisation, so the site's `INSERT` statements don't name the column. With no organisation set it gives PauseAI UK's, `coalesce(nullif(current_setting('app.org', true), ''), '1')`, because between the migration and the new code going live the old code inserts with nothing set, and a strict default would fail every insert. A later migration can make it strict.

Netlify's read-only role, `netlifydb_readonly`, is given `BYPASSRLS`, so it reads every organisation's rows. Without it the nightly backup's `pg_dump` stops at the first table with a policy.

| `supporters` | Today | After |
| --- | --- | --- |
| an existing row | `id` 812 | `id` 812, `org_id` 1 |
| Jane signs the march's form | none | `id` 9001, `org_id` 2 |
| Jane also joins PauseAI UK | none | `id` 9002, `org_id` 1 |

Jane is two separate supporters. Records are joined into one supporter, by email or phone, only within one organisation, and a test checks that. If she unsubscribes from one organisation's emails, the other's still reach her.

### What else changes

- A table that belongs to another has the column too, and its foreign key covers both columns (`org_id, mailing_id`). A message can't point at another organisation's broadcast.
- A unique key on a typed value or an outside service's id becomes unique within an organisation. Examples are an opted-out address, a campaign's slug and a Luma id. An upsert's `ON CONFLICT (email)` becomes `ON CONFLICT (email, org_id)`.
- `postcode_places` needs no column for the country. An organisation's rows are its own country's codes, so a German 10115 and a US 10115 are different organisations' rows.
- A migration that inserts rows has no organisation set, so it names one.
- Each view is set to `security_invoker`, so the policies apply through it.
- `supporters_list` is a materialised view, which can't have a policy. It keeps every organisation's rows, each with its `org_id`, under a new name, `supporters_list_all`. An ordinary view takes the name `supporters_list` and filters by the transaction's organisation, so no query changes. `site_queries` can read the view but not the materialised view. It refreshes it through a function that runs as the owner (`refresh_supporters_list()`). A refresh run for one organisation keeps the others' rows.
- The owner rebuilds the list, and sees every organisation's rows while it does. So each join in the views beneath it that's on an outside service's id or a typed value (a Luma user, a CiviCRM contact, a postcode, a place's name, an address) also says "and the same organisation". A test puts Jane in both organisations with the same Luma id, CiviCRM id, email and postcode, and checks each organisation's list counts only its own records. `investments/kept-supporters-list.md` has a simpler way, for later.
- Postgres won't use an index on a worked-out value, such as `lower(email)` or `details->>'id'`, for a query a policy limits. So the values queries look rows up by, in the site's code and in the views, become columns Postgres fills in: a form entry's and a politician's email in lower case, and the politician and blocked address an audit log entry is about. The audit log's two are a stopgap until a politician's history has a table of its own (`investments/politician-history.md`).
- A key's organisation is its last column, `(luma_user_id, org_id)`. On a table it hasn't counted yet, Postgres would otherwise take an index starting with the organisation as a good way to find a policy's rows, and miss the one it needs.
- Under a policy, Postgres checks a row's organisation before anything else in an `UPDATE`'s `WHERE`. A subquery there that takes the first row not locked (`LIMIT 1 FOR UPDATE SKIP LOCKED`) then runs once for each row, and takes one more each time. The code that takes letters to send chooses them first, in a `WITH`.
- `errors_seen` is the only table whose `org_id` can be null. A null means the error belongs to no organisation, and every organisation sees it.

### How a query is limited

`lib/server/db.server.ts` is the only file that connects to the database. It starts every transaction with:

```sql
SELECT set_config('app.org', '2', true), set_config('role', 'site_queries', true);
```

The setting tells the policies which organisation the query is for. The role is one the policies apply to. Both last until the transaction ends. A query on its own is sent with the opening as one batch, which Postgres runs as one transaction. If the code doesn't know the organisation, `db.server.ts` throws before sending anything. Tests and scripts that need every organisation's rows, to empty the tables say, use `queryAsOwner()`, which a check keeps out of the site's code.

Three things were tested on Netlify, and a builder needs to know them:

- The opening statements work through Netlify's pooler, inside a transaction. The pooler refuses a setting given when connecting, so `SET LOCAL` is the only way.
- The site's own role (`netlifydb_owner`) skips policies. Without the switch of role, nothing is limited.
- The opening statements, the query and the commit cost one trip only when handed to Postgres.js together. Awaited one by one, they cost three. `transaction()` uses Postgres.js's `begin()` today, which waits after `BEGIN`, so its opening statements go with the transaction's first query.

### Checks in CI

- Every table has the column, its default and a policy, except `organisations`, `staff_accounts` and `staff_sessions`. The check reads Postgres's own catalogue, so a new table fails until it has all three.
- `site_queries` can read no materialised view directly.
- The `organisations` table holds exactly the ids in the code.
- Only `db.server.ts` imports the database driver, and none of its exports can query without the opening statements.

Migrations run as the database's owner, which the policies don't apply to. A person reviews any migration that copies rows.

### Staff accounts

There is one set of staff accounts. A person logs in with the same Google account at pauseai.uk/staff and at aitreaty.now/staff, and the address decides which organisation they're working in. Being logged in at one address doesn't log them in at the other, because the session's cookie belongs to the address.

`staff_accounts` and `staff_sessions` hold the person and their login, and have no `org_id`. What a person can open moves out of `staff_accounts.permissions` into a table that belongs to an organisation:

```sql
CREATE TABLE staff_permissions (
  email text NOT NULL REFERENCES staff_accounts ON DELETE CASCADE,
  permissions text[] NOT NULL,
  org_id smallint NOT NULL DEFAULT …,   -- the tolerant default, and the policy, as every table has
  PRIMARY KEY (email, org_id)
);
```

| `staff_permissions` | org_id | email | permissions |
| --- | --- | --- | --- |
| Jo at PauseAI UK | 1 | jo@pauseai.uk | supporters, outreach |
| Jo at AI Treaty Now | 2 | jo@pauseai.uk | supporters/people |
| Sam, who is only at AI Treaty Now | 2 | sam@pauseai.uk | supporters/people, admin/accounts |

- **The Accounts page** is today's page, at each organisation's address. It shows who can open that organisation and what. Its admins add people and tick permissions for it alone.
- **With nothing ticked,** a person gets the organisation's default (`newStaff` in its entry). At PauseAI UK that's Press and Asks, as today. At AI Treaty Now it's the dashboard and Your account, which are outside the tree of parts. A person's first login at an organisation, or an admin's Add staff there, gives them a row with it.
- **Remove** on the Accounts page deletes the whole account, at every organisation, as it does today. In phase 1 only PauseAI UK has staff pages, so nobody sees a difference. What Remove does on a second organisation's Accounts page is decided in phase 3b.
- **When AI Treaty Now's staff pages open (phase 3b),** a migration gives it everyone who can open PauseAI UK's Supporters, so PauseAI UK's staff can work with its list straight away. The same migration makes each of PauseAI UK's admins an admin there, on All for every part of AI Treaty Now's that has notifications, so someone can add its staff and someone hears of a failed job. Later, a new person is added to one organisation only.
- **Google's login** is the same client for both. aitreaty.now's address to return to is added to the client in the Google Cloud console.
- **A Gmail connection belongs to one organisation.** A mailbox is connected on one organisation's staff pages, and is read and sent from for that organisation alone. So the job that reads Gmail knows which mailboxes are an organisation's. The connection's columns (`gmail_token`, `gmail_connected_at`, `gmail_history_id`, `gmail_name`) move out of `staff_accounts` into a table of their own, `gmail_connections`, with an `org_id`, and one row for a mailbox. Every connection there today becomes PauseAI UK's. This is done in phase 6, when a second organisation first connects a mailbox.
- **Two other tables about a staff member** belong to an organisation like any table: `deals_with` (the parts someone gets every notification for) and `staff_nav_seen` (what they've seen of the sidebar).

### Each organisation's keys

Each organisation's keys to outside services are rows of a new table:

```sql
CREATE TABLE organisation_keys (
  org_id smallint NOT NULL REFERENCES organisations,
  service text NOT NULL,        -- 'postmark', 'civicrm', 'luma', …
  secret bytea NOT NULL,        -- encrypted
  set_by text NOT NULL,
  set_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, service)
);
```

An admin pastes a key into the organisation's Keys page, a new part under Admin (`admin/keys`). The site encrypts and saves it. A key can be replaced there but never read back. For each service the organisation's parts need, the page says:

- whether its key is set, when and by whom;
- whether the key works. The site asks the service something harmless with it, such as asking Luma for the calendar's name, when the page is opened and after a key is saved;
- which part needs it. The part is off until the key is set.

Keys are encrypted as each staff member's Gmail token is today (`lib/email/gmail-tokens.server.ts`, AES-256-GCM). The secret is a new one in Netlify's environment, `ORG_KEYS_KEY`, of 32 random bytes. It's separate from `GMAIL_TOKEN_KEY`, so either can be changed without the other.

A service's keys move from the environment into the table in the phase where the service starts working for more than one organisation. PauseAI UK's move too, so the code finds every key one way.

- Phase 3b: Luma's key and webhook secret.
- Phase 5: CiviCRM's.
- Phase 6: Postmark's.
- Phase 7: WhatsApp's.
- Phase 8: the SMS service's, which goes straight into the table.

For each service, PauseAI UK's key is pasted in first. Then the code that reads the table is deployed. Once the service is seen working, the variable is deleted from Netlify. On a developer's machine a key can still come from the environment, and fixture builds keep their fake keys.

Keys that every organisation shares stay in the environment: the database's address, Google's login, Anthropic and the schedule's secret.

## Staff pages

### Parts

An organisation's parts are defined with the staff tree that permissions and notifications already use (`lib/staff-sections.ts`). The tree has four sections (Supporters, Politicians, Outreach, Admin), and each section has parts, such as Supporters' People, Campaigns and Broadcasts.

An organisation lists what it has the way an admin ticks what a person can open. An entry is a section, meaning every part in it, or one part, such as `supporters/people`. That one list decides:

- what's in the organisation's sidebar;
- which sections and parts an admin can tick for its staff;
- which notifications its staff can get, as each kind of notification belongs to a part;
- which tiles its dashboard shows;
- which webhooks it accepts;
- which keys its Keys page asks for.

`requireStaff()` refuses a page in a part the organisation doesn't have, so that page is a 404 at its address.

A part is generalised in the phase that first gives it to a second organisation, in its logic and in its words. Until then it can hold what is PauseAI UK's alone, such as MPs, the three topics and "written to their MP", because no other organisation's staff can open it (`docs/code-structure.md`, "Organisations").

### Design

`styles/tokens.css` keeps the sizes, spacing and type scale that every page uses. Each organisation has a theme, which is its colours, fonts and logo.

- An organisation's public pages can look entirely different from another's.
- The staff pages have one design for every organisation. They take only the accent colour and logo from the theme.

### Dates and times

Every date and time on the staff pages is London's today (`lib/staff-time.ts`). So are the day a thing is filed under and the time a broadcast is scheduled for. `Europe/London` is written into about 18 files and `en-GB` into about 36.

- Each becomes the organisation's own time zone. AI Treaty Now's is Pacific time, as its first march is on the west coast.
- Dates and times are written the country's way: "9 Dec 2026, 14:30" in the UK, and "Dec 9, 2026, 2:30 PM" in the US, where the 24-hour clock is little used.
- In a country with more than one time zone, every time has its zone beside it: "Feb 13, 2027, 11:00 AM PT". PauseAI UK's times stay without one.
- An event's own time zone isn't kept today. Luma sends an event's start as a moment in UTC, which is stored exactly, and its time zone beside it, which isn't stored. The public events list shows each event in its own zone, straight from Luma, without naming the zone. The staff pages show it in London's. That stays until an organisation outside the UK gets Events ("Later").

## Code layout

### Public sites

Each organisation's public pages are in a folder of their own, below the top level of `app/`, named by its `slug`. Its content and pictures are arranged the same way.

```
app/(sites)/(pauseai-uk)/     PauseAI UK's pages, in (site), (tools) and (march)
app/(sites)/(ai-treaty-now)/  AI Treaty Now's
app/(sites)/_components/      the marches' sections, which both sites use
lib/content/<organisation>/
public/<organisation>/        its images/, pdfs/, videos/ and data/
```

The words of components that any site or the staff pages use, such as the spam check's, are at the top of `lib/content/`. The pictures the staff pages show whatever the organisation are in `public/shared/images/`.

### Texts

In `lib/broadcasts/` today, a text broadcast always means WhatsApp. The code changes so that a text is sent through one of several providers. WhatsApp and SMS are each one provider.

- A provider sends a message, reads a reply, records that someone has stopped, and says what a phone number can receive.
- Code that doesn't depend on the provider is written once: who a broadcast is for, consent, scheduling, replies and staff's answers.
- Code that only one provider needs stays with that provider. For WhatsApp that's templates and their approval. For SMS it's message length and STOP keywords.

## Phases

Each phase is one or more pull requests. The form keeps its sign-ups after phases 1 to 3a. AI Treaty Now's staff see them, and Luma has them, after 3b.

### Phase 1. Organisations in the database

Nobody sees a change. Both organisations are in the list, but PauseAI UK is the only one with data, staff pages or jobs. Everything here is described under "Database".

What it builds:

- `lib/organisations.ts`, with both organisations, and the `organisations` table with their ids.
- The code knows the organisation of every query. A request's is the one whose address it was made to. An address that is no organisation's own, such as a deploy preview's or a local server's, counts as PauseAI UK's, except AI Treaty Now's page there. A job's run and a webhook's call are told theirs. Tests and fixture builds run as PauseAI UK unless they say otherwise.
- `org_id`, its default and its policy on every table but `organisations`, `staff_accounts` and `staff_sessions`. Every row there today becomes PauseAI UK's.
- The `site_queries` role, with rights to every table, sequence, view and function the site uses, and to those made later (`ALTER DEFAULT PRIVILEGES`). `db.server.ts` starts every transaction with the opening statements.
- Unique keys, foreign keys and upserts gain `org_id`. The views are set to `security_invoker`. `supporters_list` goes behind a view ("What else changes").
- `staff_permissions`, filled from `staff_accounts.permissions`, which then goes. The Accounts page reads and writes it for PauseAI UK. The default for someone with no row is in the organisation's entry.
- A job's schedule makes a separate call for each organisation whose entry lists the job, all at once. Each call is a run of its own, with its own row in the job history and its own time limit, so one failing doesn't stop another. Only PauseAI UK has parts yet, so each job still runs once.
- The checks in CI ("Checks in CI"), and a test that the same email in two organisations stays two supporters.
- Query times in production, compared before and after, from the timing the site already keeps (`lib/server/request-timing.server.ts`).

What it leaves for later phases: what an organisation's parts decide, and its look and time zone (phase 2); AI Treaty Now's staff pages and `organisation_keys` (phase 3b); `gmail_connections` (phase 6).

It's one pull request, with three migrations: the rules, the keys, and staff's permissions. Netlify applies a deploy's migration a little before its code goes live, so for those minutes the code before runs on the database after. Some of its writes fail, and so do staff pages and logins, as `staff_accounts.permissions` has gone. That short gap is accepted. If the build failed after the migration was applied, the gap would last until a fix was deployed, so the deploy preview is seen to build and work before merging.

Before it starts: nothing.

### Phase 2. Staff pages and code layout

Built.

What phase 2 leaves for phase 3, found while building it:

- **AI Treaty Now's parts and jobs** are in its entry only in a build on fixture data, where the storyboard pictures its staff pages. 3b gives it them on the live site. Its jobs are the nightly tidying alone. The import from CiviCRM isn't among them: it reads the UK chapter's contacts with the environment's key, and the US one will differ (phase 5), if it's turned on at all.
- **Words that are the UK's**, on the parts AI Treaty Now has, and **a supporter's page and the list** showing parts it hasn't. 3a makes those parts ready for it.
- **Nobody is an admin at AI Treaty Now, or on All** for its parts. 3b's migration gives it PauseAI UK's admins, each on All ("Staff accounts").
- **Staff domains.** Who can log in is the organisation's `staffDomains`. Google's login still returns to PauseAI UK's address, until 3b.
- **PauseAI UK's content in the staff pages' code.** The staff pages and the features' logic import from `lib/content/pauseai-uk/`: its campaigns, its site's name and links, the contact preferences' words. Each is generalised when its part is given to a second organisation ("Parts").

### Phase 3a. The march's form keeps its sign-ups

Everything here can be built with no new key and nothing set up in another service, but for the one line under "Before it's deployed".

The form is the same code as PauseAI UK's march form.

- It keeps the sign-up as one of AI Treaty Now's form entries, and the existing supporters code turns it into a supporter. Nobody at AI Treaty Now can see them until its staff pages open (3b). It doesn't add the person to Luma yet (3b).
- It's checked by Turnstile alone. We send no confirmation email.
- It asks for a ZIP code, which is required, and not for a state or a city. The City field it has today goes. A ZIP code is unique across the US and gives the town and state.
- It refuses a ZIP code that isn't a real one, once the list of them has been loaded. While the list is empty it takes any five digits. So the form is for people in the US only.
- A new job, "Import postal codes", loads the list for the organisation's country. GeoNames has such a file for about a hundred countries. For the US it downloads GeoNames' file (download.geonames.org/export/zip/US.zip, about 40,000 rows of ZIP code, place, state and coordinates, free with credit, and no key) and writes each row into the organisation's `postcode_places`, adding new ZIP codes and updating changed ones. It runs monthly, and from the Scheduled jobs page, for every organisation but those in the UK, whose postcodes are looked up one at a time at postcodes.io. Someone runs it once when this phase is deployed.
- A phone number typed with no country code is read as one of the organisation's country, so ten digits at AI Treaty Now become `+1…`. Today `lib/phone.ts` has the UK's rules written by hand, `0…` becoming `+44…`. It moves to Google's phone number library (`libphonenumber-js`), which knows every country's rules. `phoneNumber()` keeps its name and takes the country as well as what was typed. It gives the international form, as stored today, or says the number isn't valid. The staff pages show a number the country's way, such as `(415) 555-0100`.
- It links to no privacy policy, as today.

The form's tick box becomes one for texts alone.

- It sits beside the phone field and starts unticked. The phone number stays optional.
- Email needs no tick in the US.
- A ticked box counts as written consent, the stricter of the US standards for texts. So it holds whichever standard applies to a non-profit's texts.
- The existing `forms` table says what a form's tick means. This form's row says texts and not email.
- The words by the box are what US carriers expect, written by a person: who the texts are from, that message and data rates may apply, how often they come, and that replying STOP ends them.

The parts AI Treaty Now already has are made ready for it, in their logic and their words ("Parts"), in a build on fixture data, where the storyboard pictures them.

- The words that are the UK's go: Supporters' intro ("written to their MP"), a supporter's reasons ("A member of the UK chapter in CiviCRM", "joining PauseAI"), and "orange numbers" on Your account, where its numbers are blue. A person writes what replaces them.
- A supporter's page and the list show Events, Letters to MPs and Broadcasts only where the organisation has those parts.

A new storyboard flow shows someone signing up on the march's page, and, in the fixture build's staff pages, an AI Treaty Now staff member seeing them in Supporters.

Before it's deployed:

- aitreaty.now and www.aitreaty.now added to the existing Turnstile widget's hostnames, in Cloudflare. The key stays the same. A form that keeps what it's sent can't go live without its spam check, so this one piece of setup can't wait for 3b.
- The states' privacy laws checked (Q1), as this is when the site first keeps people's details for AI Treaty Now.

### Phase 3b. Luma, keys and AI Treaty Now's staff pages

Everything here waits on a key or on something set up in another service.

The form adds the person to the march's event on AI Treaty Now's own Luma calendar. If Luma fails, the sign-up is kept and Luma is tried again. Those who signed up during 3a are added then.

`organisation_keys`, its encryption and the Keys page are built ("Each organisation's keys"). Luma's key and webhook secret move into it, for both organisations.

AI Treaty Now's staff pages open at aitreaty.now/staff.

- Its entry has its parts and its jobs on the live site, and the switch that gives it them only in a build on fixture data goes (`organisations(fixtures)` in `lib/organisations.ts`).
- They have a login, the existing Supporters list and supporter pages, and Admin's Accounts, Keys and Scheduled jobs pages. Every other staff page is a 404. Scheduled jobs lists only the jobs that run for AI Treaty Now, which are those in its entry.
- Google's login takes the organisation's own address and domains. Today it's limited to the pauseai.uk domain, with the live address fixed as `https://pauseai.uk` (`lib/accounts/google-login.server.ts`, `gmail.server.ts`). The live site already passes a login on to a deploy preview, in a note it signs. If the same can carry a login to aitreaty.now, nothing needs adding in Google's console and this moves to 3a. That's to be checked.
- A migration gives it everyone who can open PauseAI UK's Supporters, and makes PauseAI UK's admins admins there, each on All ("Staff accounts").
- Its supporters have no place on a map yet.

Before it starts:

- AI Treaty Now's Luma calendar, its key, and the march's event on it.
- `ORG_KEYS_KEY` set in Netlify.
- aitreaty.now's address to return to, added to Google's login.
- `www.aitreaty.now` added in Netlify. Its certificate doesn't cover it today.

### Phase 4. States, ZIP codes and the map

- A ZIP code is kept where a UK postcode is, in the `postcode` column of the form entry or CiviCRM contact it came from.
- A US ZIP code is looked up in the list loaded in phase 3a. PauseAI UK keeps postcodes.io, which only knows the UK. The list is checked against the ZIP codes people have given, for any it lacks.
- The state is never stored on the person. It's worked out from the ZIP code each time, as a UK supporter's nation is from their postcode.
- The `country` column of `postcode_places` and `named_places` holds the UK nation today. It's renamed `region`, and holds the state for a US organisation.
- A US supporter's page shows their state and ZIP code. The supporters list's filter is labelled "Nation" or "State" by the organisation's country.
- A supporter's page shows where they are on a small map of the US, placed by their ZIP code's coordinates, as a UK supporter's does on a map of the UK (`lib/supporters/uk-map.ts`). The map is chosen by the organisation's country. The UK's is an outline from Natural Earth's public-domain data, drawn with d3-geo, and the US's comes from the same source, with Alaska and Hawaii set beside the mainland.

Before it starts: nothing.

### Phase 5. AI Treaty Now's supporters from CiviCRM

Its supporters come from PauseAI Global's CiviCRM, with the US chapter's key. That's over 1,000 people who have agreed to hear from it. Today the import is written for the UK chapter's key and the UK's two lists, and tells CiviCRM a sign-up came from `pauseai.uk:…`.

- The imported people appear in AI Treaty Now's Supporters, joined with anyone who has signed the march's form.
- CiviCRM's key moves into `organisation_keys`, for both organisations.
- AI Treaty Now's Scheduled jobs page gains the import.
- Nobody is emailed yet.

Before it starts:

- The US chapter's CiviCRM key.

### Phase 6. AI Treaty Now's emails

AI Treaty Now gains `supporters/broadcasts` and Admin's Sent emails.

- Broadcasts go through Postmark, from hello@aitreaty.now, on a Postmark server of its own in PauseAI UK's Postmark account.
- Who an email is from becomes the organisation's. Today the code has "PauseAI UK" at hello@pauseai.uk for broadcasts, policy@pauseai.uk as the default sender, the mail domains `letters.pauseai.uk` and `notify.pauseai.uk`, and `@pauseai.uk` at the end of every message's id.
- Every email has an unsubscribe link and AI Treaty Now's postal address, which is its fiscal sponsor's: Nightingale Action, 2108 N St, Ste N, Sacramento CA 95816. US law asks for "a valid physical postal address of the sender" in a commercial email (15 U.S.C. § 7704(a)(5)(A)(iii), https://www.law.cornell.edu/uscode/text/15/7704). The address is part of the organisation's entry in `lib/organisations.ts`.
- The unsubscribe link and the contact preferences page are the existing ones (`/contact-preferences`), served at aitreaty.now in its look.
- The site reads replies to hello@aitreaty.now through Gmail, which that mailbox has to allow once. So AI Treaty Now's `staffDomains` gains aitreaty.now, hello@aitreaty.now is given a staff account there, and someone logs in as it once and connects its Gmail, as AI Treaty Now's.
- Postmark's keys move into `organisation_keys`, for both organisations.
- The site names itself "PauseAI UK (https://pauseai.uk)" to Wikidata and the map tiles. That becomes the organisation's name.

Who may be sent what is worked out in the database, by the views `consent_answers`, `consent_stops` and `contact_permissions`. With `org_id` they keep to one organisation's rows, but their rules are PauseAI UK's, written into the SQL:

- the three topics (newsletter, events, volunteering), which are also in the check constraints of `opt_outs`, `preference_choices` and `mailings`;
- a CiviCRM member gets the newsletter unless they've unsubscribed;
- unsubscribing from the newsletter stops events too;
- following the Luma calendar counts as a yes to events;
- a volunteer who joined before 30 June 2026 can be texted.

This phase makes the topics and the rules each organisation's own. AI Treaty Now starts with one topic, Updates, and the US rule for email: anyone can be emailed until they unsubscribe. How the rules are stored is still to be designed.

Before it starts:

- aitreaty.now added to the Google Workspace as a secondary domain, as pauseai.uk is.
- hello@aitreaty.now made there as a mailbox of its own.
- A Postmark server for AI Treaty Now, and its DNS records added for aitreaty.now.

### Phase 7. Text providers

WhatsApp becomes one provider ("Texts"), and PauseAI UK's texts work as before. Three things written for WhatsApp in the UK change with it:

- WhatsApp's keys move into `organisation_keys`. Today there's one number and one community link.
- A text broadcast's cost is shown in pounds, from Meta's price list in pounds.
- A number starting `+447` is taken to be a mobile that can get texts. That becomes a question for the phone number library, by country. In the US a mobile can't be told from a landline by its number, so there the provider's refusal is what marks a number as unable to get texts.

Before it starts: nothing.

### Phase 8. SMS

SMS is added as a second provider, for AI Treaty Now.

SMS does less than WhatsApp, so the writer shows only what the organisation's provider can do. This is from general knowledge of US SMS, to confirm with the service chosen.

- **The same:** words with merge fields, links in the words, a second version for those who meet a condition, replies and staff's answers.
- **Different:** a picture goes as MMS, which costs more. A text is charged by its length. There's no approval of each text, as the number's registration covers it. Replying STOP must work, and the site records it.
- **Not there:** buttons, a map at the top, read ticks, emoji reactions, the waiting room and community link.

Before it starts:

- A service chosen to send SMS.
- The sending number registered with the US carriers. The SMS service submits the registration, with what the texts are for, sample messages and how people opt in. It can take from days to a few weeks, and has a one-off fee and a monthly one.
- Nightingale Action's legal name and US tax number, for the registration. The tax number isn't kept in the code.
- A privacy policy, if the registration asks for one, which it probably does. AI Treaty Now has none until then.
- The states' own rules on texts checked, such as hours when they can't be sent. Those hours go by the time where the person is, so a text's time is worked out from the person's state.

### Later

No phase depends on these.

- **Times in more than one zone.** One component shows every time on the staff pages, in the organisation's zone with its label. On hover it shows the same moment in the viewer's own zone, and in the event's zone if that differs. It's built when an organisation works across zones.
- **Politicians outside the UK.** The bodies (Commons, Lords, Scottish Parliament, Senedd, NI Assembly) are in about 40 files, each with its import, and constituencies in about 71. The four nations, parties, salutations, Early Day Motions, Email your MP and the ControlAI imports are the UK's too. They change when an organisation outside the UK gets Politicians.
- **Press outside the UK.** The survey searches Google News's British edition, and sorts coverage as PauseAI UK's, Global's or the US's.
- **Events outside the UK.** An event's time zone is saved from Luma in a new column of `luma_events`, and its time is shown in that zone with the zone's label, on the staff pages and the public ones. Each event's default owner is a named person's address in the code (`lib/events/owners.ts`).

## Personal data

- AI Treaty Now's supporters are kept apart from PauseAI UK's from phase 3a. `docs/data-protection.md` gains a section for each organisation, listing what the site holds for it.
- Erasing a supporter erases them from one organisation. If the same person is a supporter of another, they ask that organisation separately.
- The staff pages' words that mention GDPR change for an organisation outside the UK. They're on the erasure page ("for example a GDPR erasure request", `lib/erasure/copy.ts`) and in the notes ("as they can via GDPR", the notes' `copy.ts`).

### What differs by country

What a site has to ask of a visitor or supporter is a setting of the organisation's country.

| Setting | PauseAI UK | AI Treaty Now |
| --- | --- | --- |
| Cookie banner | shown, and analytics waits for its yes | none. A test fails if one of its pages shows one |
| Analytics | loads after the banner's yes | none today. If added, it loads without asking |
| Before emailing someone | a tick on the form | nothing. They can unsubscribe |
| What every email carries | an unsubscribe link | an unsubscribe link and its postal address |
| Before texting someone | a tick on the form | a tick for texts alone, with the carriers' wording |
| Privacy policy | has one | none until SMS needs one (phase 8) |

## Open questions

Q1. Do California's or other states' privacy laws ask anything of AI Treaty Now's site that US federal law doesn't? A quick search on 10 Dec 2026, which isn't legal advice, found:

- California's main privacy law (CCPA) generally doesn't apply to non-profits, by the Attorney General's own FAQ (https://oag.ca.gov/privacy/ccpa).
- California's law requiring a privacy policy (CalOPPA) covers sites "operated for commercial purposes". Whether a non-profit's site counts wasn't settled in anything the search found.
- Colorado's, New Jersey's, Maryland's and Minnesota's privacy laws do cover non-profits, but only above a size: 100,000 of the state's residents a year, or 35,000 in Maryland. AI Treaty Now is far below that.

So nothing found requires a privacy policy, a cookie notice or a way to ask for deletion at AI Treaty Now's size. CalOPPA is the one to ask a lawyer or Nightingale Action about.

Q2. What do the health checks ask for a second organisation? UptimeRobot asks `/api/health` at pauseai.uk, so each check reads PauseAI UK's rows alone (`lib/oversight/health.server.ts`, `docs/operations.md`, "The health checks"). Nothing checks AI Treaty Now's jobs, sending or sign-ups once it has them. The checks also expect every job and every product, such as letters to politicians, which an organisation with only some parts hasn't. To look at before AI Treaty Now's first job runs (phase 3).

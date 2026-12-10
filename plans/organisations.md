# Organisations

The site serves one organisation today, PauseAI UK. AI Treaty Now (aitreaty.now) is the second. It's run by the same people as PauseAI UK today, and is fiscally sponsored in the US by Nightingale Action, whose legal name, address and tax number it uses. Germany, Sweden and others may follow, up to about ten.

Each organisation gets its own public site, staff pages, supporters and broadcasts. They all run from this one app and one database, and no organisation can see another's data.

The first thing AI Treaty Now needs is for the March for an AI Treaty's form, which keeps nothing today, to keep each sign-up where its staff can see them. Then an import from its CiviCRM and email broadcasts, and last SMS.

## What people notice

|                          | Today                                                    | New                                                                                                             |
| ------------------------ | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| The march's form | says registering isn't open, and keeps nothing | keeps the sign-up for AI Treaty Now and adds the person to the march's Luma event, behind Turnstile |
| Staff pages              | at pauseai.uk/staff only                                 | each organisation has its own, so aitreaty.now/staff shows only AI Treaty Now's data                            |
| Logging in | a @pauseai.uk Google account | the same account at either address. What it can open is set for each organisation, on that organisation's Accounts page |
| How staff pages look     | PauseAI UK's orange and logo                             | the same pages in each organisation's colour, with its logo                                                     |
| Parts of the staff pages | every organisation would have all of them                | each organisation has only the parts it uses. AI Treaty Now starts with Supporters' People                                |
| Admin's pages            | one list each of accounts, changes, errors, jobs, emails | each organisation sees only its own. An error that belongs to no organisation is shown to all of them           |
| A scheduled job          | runs once                                                | runs once for each organisation that uses it, with that organisation's keys. One failing doesn't stop the others |
| Keys to outside services | Netlify's environment variables                          | each organisation's own keys (Postmark, CiviCRM, SMS) are entered on its settings page and kept encrypted       |

PauseAI UK's staff see no change except in the last two rows.

## Organisations and countries

An organisation owns its data, sends its messages and has its own staff. A country is a setting of an organisation. It decides which import of politicians it uses, how phone numbers are read, and which ways of texting it can use.

The list of organisations is in code, in `lib/organisations.ts`. Each entry has an id that never changes, so an organisation can be renamed without touching the database.

```ts
{ id: 1, name: "PauseAI UK", origin: "https://pauseai.uk", otherHosts: ["www.pauseai.uk"], country: "GB", timeZone: "Europe/London", staffDomains: ["pauseai.uk"], parts: "all" }
{ id: 2, name: "AI Treaty Now", origin: "https://aitreaty.now", otherHosts: ["www.aitreaty.now"], country: "US", timeZone: "America/Los_Angeles", staffDomains: ["pauseai.uk"], parts: ["supporters/people", "admin/accounts", "admin/keys"] }
```

`origin` is the organisation's primary address. The code redirects a request to any of its `otherHosts` to the same page at the primary address, as Netlify only does that for pauseai.uk.

`staffDomains` are the email domains whose Google accounts can log in to the organisation's staff pages. Both take @pauseai.uk accounts today. AI Treaty Now's gains aitreaty.now in phase 4, so its mailbox can log in.

`timeZone` is the organisation's time zone. Every date and time on the staff pages is London's today (`lib/staff-time.ts`), as are the day a thing is filed under and the time a broadcast is scheduled for. Each becomes the organisation's own zone, and `Europe/London` is written into about 18 files that change. Dates are also written the organisation's country's way, "9 Dec 2026" in the UK and "Dec 9, 2026" in the US. An event keeps its own time zone, as it has today. AI Treaty Now's is Pacific time, as its first march is on the west coast. In a country with more than one time zone, every time on the staff pages has its zone beside it, as "Feb 13, 2027, 11:00 AM PT". PauseAI UK's stay without one.

A request's organisation comes from the address it was made to, which `lib/site-hosts.ts` already works out. A scheduled job's run and a webhook's call each carry their organisation's id.

## Database

### The column and its policy

Every table but `organisations` and the two that hold staff's logins ("Staff accounts", below) gains an `org_id` column, and Postgres's row-level security limits each query to one organisation's rows. Politicians, press coverage and the looked-up places (`postcode_places`, `named_places`) all belong to an organisation.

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

One loop in the migration runs these for each table. The first default gives every existing row to PauseAI UK. The second fills in the organisation of the transaction, so the site's `INSERT` statements don't name the column.

| `supporters`                | Today    | After                     |
| --------------------------- | -------- | ------------------------- |
| an existing row             | `id` 812 | `id` 812, organisation 1  |
| Jane signs the march's form | none     | `id` 9001, organisation 2 |
| Jane also joins PauseAI UK  | none     | `id` 9002, organisation 1 |

Jane is two separate supporters. Records are joined into one supporter, by email or phone, only within one organisation, and a test checks that. If she unsubscribes from one organisation's emails, the other's still reach her.

### What else changes

- A table that belongs to another has the column too, and its foreign key covers both columns (`org_id, mailing_id`), so a message can't point at another organisation's broadcast.
- A unique key on a typed value or an outside service's id becomes unique within an organisation: a staff email, an opted-out address, a campaign's slug, a Luma id. An upsert's `ON CONFLICT (email)` becomes `ON CONFLICT (org_id, email)`.
- A migration that inserts rows has no organisation set, so it names one.
- Each view is set to `security_invoker`, so the policies apply through it. `supporters_list` is a materialised view, which can't have a policy, so the site reads it through a view that filters by organisation.
- `errors_seen` is the only table whose `org_id` can be null, for an error that belongs to no organisation. Every organisation sees it.

### Staff accounts

There is one set of staff accounts. A person logs in with the same Google account at pauseai.uk/staff and at aitreaty.now/staff, and the address decides which organisation they're working in. Being logged in at one doesn't log them in at the other, as the session's cookie is the address's own.

`staff_accounts` and `staff_sessions` hold the person, their login and their Gmail connection, and have no `org_id`. What a person can open moves out of `staff_accounts.permissions` into a table that belongs to an organisation like any other:

```sql
CREATE TABLE staff_permissions (
  org_id smallint NOT NULL DEFAULT current_setting('app.org')::smallint REFERENCES organisations,
  email text NOT NULL REFERENCES staff_accounts,
  permissions text[] NOT NULL,
  PRIMARY KEY (org_id, email)
);
```

| `staff_permissions` | org_id | email | permissions |
| --- | --- | --- | --- |
| Jo at PauseAI UK | 1 | jo@pauseai.uk | supporters, outreach |
| Jo at AI Treaty Now | 2 | jo@pauseai.uk | supporters/people |
| Sam, who is only at AI Treaty Now | 2 | sam@pauseai.uk | supporters/people, admin/accounts |

- Each organisation's Accounts page is today's page, at its own address, showing who can open that organisation and what. Its admins add people and tick permissions for it alone.
- Someone with no row for an organisation gets that organisation's default: Press and Asks at PauseAI UK, as today. At AI Treaty Now they get the dashboard and Your account, which are outside the tree of parts, and nothing else until an admin ticks them.
- The other tables about a staff member belong to an organisation like any table: `deals_with`, the parts someone gets every notification for, and `staff_nav_seen`, what they've seen of the sidebar.
- When AI Treaty Now is set up, a migration gives it the people who can open PauseAI UK's Supporters today, so PauseAI UK's staff can work with its list from the start. Later, someone new is added to one organisation only.
- Google's login is the same client. aitreaty.now's address to return to is added to its list in the Google Cloud console.

### Each organisation's keys

Each organisation's keys to outside services are rows of `organisation_keys`. An admin pastes a key into a page of the organisation's staff pages, a new part under Admin, and the site encrypts and saves it. A key can be replaced there but never read back.

The page lists each service the organisation's parts need, and for each says:

- whether its key is set, when and by whom;
- whether the key works, by asking the service something harmless with it, such as Luma for the calendar's name, when the page is opened and after a key is saved;
- which part needs it, and that the part is off until it's set.

They're encrypted as each staff member's Gmail token is today (`lib/email/gmail-tokens.server.ts`: AES-256-GCM), with a secret of their own in Netlify's environment, `ORG_KEYS_KEY`, which is 32 random bytes. It's separate from `GMAIL_TOKEN_KEY`, so either can be changed without the other.

A service's keys move from the environment into the table in the phase where it starts working for more than one organisation, PauseAI UK's too, so the code finds every key one way:

- phase 3: Luma's key and webhook secret;
- phase 4: Postmark's and CiviCRM's;
- phase 5: WhatsApp's.

For each, PauseAI UK's key is pasted in first, then the code that reads the table is deployed, then the variable is deleted from Netlify once the service is seen working. On a developer's machine a key can still come from the environment, and fixture builds keep their fake keys.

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

Keys every organisation shares stay in the environment: the database's address, Google's login, Anthropic and the schedule's secret.

### How a query is limited

`lib/server/db.server.ts` is the only file that connects to the database. It starts every transaction with:

```sql
BEGIN; SET LOCAL app.org = '2'; SET LOCAL ROLE site_queries;
```

The setting tells the policies which organisation the query is for. The role is one the policies apply to, which the site's own role isn't. If the code doesn't know the organisation, `db.server.ts` throws before sending anything.

### Checks in CI

- Every table but `organisations`, `staff_accounts` and `staff_sessions` has the column, its default and a policy. The check reads Postgres's own catalogue, so a new table fails until it has all three.
- The `organisations` table holds exactly the ids in the code.
- Only `db.server.ts` imports the database driver, and none of its exports can query without the opening statements.

Migrations run as the database's owner, which the policies don't apply to. A person reviews any migration that copies rows.

### What was tested on Netlify

- The opening statements work through Netlify's pooler, inside a transaction. The pooler refuses a setting given when connecting, so `SET LOCAL` is the only way.
- The site's own role (`netlifydb_owner`) skips policies, so without the switch of role nothing is limited.
- The opening statements, the query and the commit cost one trip only when handed to Postgres.js together, not awaited one by one.

## Code layout

### Public sites

Each organisation's public pages move into a folder of their own, below the top level of `app/`. Its content and pictures are arranged the same way.

```
app/(sites)/(pauseai-uk)/     today's (site), (tools) and PauseAI UK's (march) pages
app/(sites)/(ai-treaty)/      today's (march)/(treaty)
lib/content/<organisation>/
public/images/<organisation>/
```

Components that two sites use, such as the marches' sections, stay in shared folders.

### Design

`styles/tokens.css` keeps the sizes, spacing and type scale that every page uses. Each organisation has a theme, which is its colours, fonts and logo.

- An organisation's public pages can look entirely different from another's.
- The staff pages have one design for every organisation. They take only the accent colour and logo from the theme.

### Parts

An organisation's parts are defined with the staff tree that permissions and notifications already use (`lib/staff-sections.ts`). The tree has four sections (Supporters, Politicians, Outreach, Admin), and each section has parts, such as Supporters' People, Campaigns and Broadcasts.

An organisation lists what it has in the same way an admin ticks what a person can open. An entry is a section, which means every part in it, or one part, such as `supporters/people`. PauseAI UK has every section. AI Treaty Now starts with `supporters/people`, and gains `supporters/broadcasts` in phase 4.

That one list decides:

- what's in the organisation's sidebar;
- which sections and parts an admin can tick for its staff;
- which notifications its staff can get, as each kind of notification belongs to a part;
- which scheduled jobs run for it;
- which webhooks it accepts;
- which keys its settings page asks for.

`requireStaff()` refuses a page in a part the organisation doesn't have, so that page is a 404 at its address.

No code asks which organisation it's running for. It asks whether the organisation has a part, or reads one of its settings, such as its country or time zone. So the dashboard shows the politicians' tile to any organisation that has Politicians, and a new organisation gets the right pages from its entry in `lib/organisations.ts` alone. A check fails on code outside that file that compares an organisation's id or name.

### Texts

In `lib/broadcasts/` today, a text broadcast always means WhatsApp. The code changes so that a text is sent through one of several providers, and WhatsApp and SMS are each one provider.

- A provider sends a message, reads a reply, records that someone has stopped, and says what a phone number can receive.
- Code that doesn't depend on the provider is written once: who a broadcast is for, consent, scheduling, replies and staff's answers.
- Code that only one provider needs stays with that provider. For WhatsApp that's templates and their approval. For SMS it's message length and STOP keywords.

## Phases

Each phase is one or more pull requests. Phases 1 to 3 are all needed for the form to open, which is wanted next week.

### Phase 1. Organisations in the database

Adds `lib/organisations.ts` and the `organisations` table. Every table gets the column and policy. Adds the role, the opening statements in `db.server.ts` and the CI checks. Staff's permissions move to `staff_permissions` ("Staff accounts", above). Each scheduled job's run and each webhook's call carries an organisation. PauseAI UK is the only organisation with data, and nobody sees a change.

`query()` sends its opening statements, the query and the commit together, so they make one trip. `transaction()` uses Postgres.js's `begin()` today, which waits after `BEGIN`, so its opening statements go with the transaction's first query. Query times in production are measured before and after.

Before it starts:

- The materialised view `supporters_list`, read through a view that keeps to the organisation, is tried on a Netlify preview.

### Phase 2. Code layout, and organisations in the storyboard

The sites' folders, the themes and the parts. Staff pages' dates and times follow the organisation's time zone and country, with "PT" beside AI Treaty Now's times. Nobody sees a change except the colour and logo on staff pages.

The storyboard can visit as an organisation's address, where today its server only answers as every site at once. New flows show:

- aitreaty.now's home page being the march, with no cookie banner, and an address it hasn't got being its 404;
- AI Treaty Now's staff pages in its colour and with its logo, with only its parts in the sidebar;
- one organisation's staff not seeing another's data.

Before it starts:

- AI Treaty Now's logo and accent colour for the staff pages.

### Phase 3. The march's form

The form keeps sign-ups, behind Turnstile, as AI Treaty Now's form entries, and adds each person to the march's event on AI Treaty Now's own Luma calendar. It's the same code as PauseAI UK's march form, which keeps the sign-up and tries Luma again if it fails. Like it, the form is checked by Turnstile alone, with no confirmation email of our own. The form asks for state and ZIP code, both required, as people in the US write a ZIP code with its state. The existing supporters code turns them into AI Treaty Now's supporters. aitreaty.now/staff has a login, the existing Supporters list and supporter pages, its Accounts page and its keys page. Every other staff page is a 404 there. Its supporters have no place on the map yet, as the lookups of postcodes and towns only know the UK.

The storyboard gets a flow of someone signing up on the march's page, and an AI Treaty Now staff member seeing them in Supporters.

The form's tick box becomes one for texts alone, beside the phone field, unticked to start with, and the phone number stays optional. Email needs no tick in the US. Texts do need consent, so the form asks for it from its first day. It's built to the stricter of the US standards, written consent, which a ticked box counts as, so it holds whichever standard applies to a non-profit's texts. The existing `forms` table already says what a form's tick means, so this form's row says texts and not email.

The words by the box are what US carriers expect, written by a person: who the texts are from, that message and data rates may apply, how often they come, and that replying STOP ends them.

The form links to no privacy policy, as today.

Before it starts:

- Google's login has aitreaty.now's address to return to.
- AI Treaty Now's Luma calendar, its key, and the march's event on it.
- `ORG_KEYS_KEY` set in Netlify.
- `www.aitreaty.now` is added in Netlify. Its certificate doesn't cover it today.
- Turnstile's key accepts aitreaty.now.
- California's and other states' privacy laws are checked (Q1).

### Phase 4. AI Treaty Now's imports and emails

Its own Admin pages. The import of its supporters from PauseAI Global's CiviCRM, with the US chapter's key: over 1,000 people who have agreed to hear from it. Email broadcasts through Postmark, from hello@aitreaty.now, on a Postmark server of its own in PauseAI UK's Postmark account. Every email has an unsubscribe link and AI Treaty Now's postal address, which is its fiscal sponsor's: Nightingale Action, 2108 N St, Ste N, Sacramento CA 95816 (US law asks for "a valid physical postal address of the sender" in a commercial email, 15 U.S.C. § 7704(a)(5)(A)(iii), https://www.law.cornell.edu/uscode/text/15/7704), which is part of its entry in `lib/organisations.ts`. The unsubscribe link and the contact preferences page are the existing ones (`/contact-preferences`), served at aitreaty.now in its look, with its one topic. Postcodes and towns are looked up in the way chosen for the organisation's country. US ZIP codes come from GeoNames' file of them (download.geonames.org/export/zip/US.zip, about 40,000 rows of ZIP code, place, state and coordinates, free with credit), loaded once into AI Treaty Now's `postcode_places`, so no outside service is asked. The form asks for the state as well as the ZIP code. A US supporter's page shows their state and ZIP code, and staff can filter supporters by state.

A ZIP code is kept where a UK postcode is, in the `postcode` column of the form entry or CiviCRM contact it came from. The state is never stored on the person. It's worked out from the ZIP code each time, as a UK supporter's nation is from their postcode. `postcode_places` and `named_places` have a `country` column that holds the UK nation today. It's renamed `region`, and holds the state for a US organisation. The supporters list's filter is labelled "Nation" or "State" by the organisation's country.

Who may be sent what is worked out in the database today, by the views `consent_answers`, `consent_stops` and `contact_permissions`. Their rules are PauseAI UK's, written into the SQL:

- the three topics (newsletter, events, volunteering), which are also in the check constraints of `opt_outs`, `preference_choices` and `mailings`;
- a CiviCRM member gets the newsletter unless they've unsubscribed;
- unsubscribing from the newsletter stops events too;
- following the Luma calendar counts as a yes to events;
- a volunteer who joined before 30 June 2026 can be texted.

With the organisation column these views already keep to one organisation's rows, but they'd apply PauseAI UK's rules to them. This phase makes the topics and the rules each organisation's own, so AI Treaty Now can have its own and the US rules for email. AI Treaty Now starts with one topic, Updates. How the rules are stored is still to be designed.

The site reads replies to hello@aitreaty.now through Gmail, which that mailbox has to allow once, as a staff member connects their own Gmail today. So AI Treaty Now's login accepts aitreaty.now accounts as well as pauseai.uk ones, hello@aitreaty.now is given a staff account there, and someone logs in as it once and connects its Gmail.

Before it starts:

- The US chapter's CiviCRM key.
- aitreaty.now added to the Google Workspace as a secondary domain, as pauseai.uk is.
- hello@aitreaty.now made there as a mailbox of its own.
- A Postmark server for AI Treaty Now, and its DNS records added for aitreaty.now.

### Phase 5. Text providers

WhatsApp becomes one provider. PauseAI UK's texts work as before.

Before it starts: nothing.

### Phase 6. SMS

SMS is added as a second provider, for AI Treaty Now.

Before it starts:

- A service chosen to send SMS.
- Nightingale Action's legal name and US tax number, for the registration. The tax number isn't kept in the code.
- The sending number is registered with the US carriers. The SMS service submits it, with what the texts are for, sample messages and how people opt in. It can take from days to a few weeks, and has a one-off fee and a monthly one.
- A privacy policy, if the registration asks for one. AI Treaty Now has none until then, and I believe the US carriers ask for its address when a number is registered.
- The states' own rules on texts are checked, such as hours when they can't be sent. Those hours are by the time where the person is, and the US has several time zones, so a text's time is worked out from the person's state.

### Later. Times in more than one zone

One component shows every time on the staff pages. It shows the time in the organisation's zone with its label. On hover it shows the same moment in the viewer's own zone, and in the event's zone if that differs. Staff times already go through the helpers in `lib/staff-time.ts`. It's built when an organisation works across zones, and no phase depends on it.

### Later. A map of US supporters

AI Treaty Now's supporters page shows its supporters on a map of the US, as PauseAI UK's does on one of the UK, placed by ZIP code. No phase depends on it.

## What's written for the UK today

Found by searching the code. Each is fixed in the phase named, and nothing here changes for PauseAI UK.

Phase 2, with the staff pages' look:

- Dates and times: `en-GB` in about 36 files and `Europe/London` in about 18 ("Organisations and countries", above).
- "PauseAI UK" and "pauseai.uk" in the staff pages' words and in the emails staff get, such as "Error on pauseai.uk server". They take the organisation's name and address.

Phase 3, with the form and the login:

- A phone number typed with no country code is read as a UK one, `0…` becoming `+44…` (`lib/phone.ts`). It's read as one of the organisation's country, so a US number of ten digits becomes `+1…`.
- Google's login is limited to the pauseai.uk domain, and the live address is fixed as `https://pauseai.uk` (`lib/accounts/google-login.server.ts`, `gmail.server.ts`). Each becomes the organisation's.

Phase 4, with imports and emails:

- Postcodes and towns are looked up at postcodes.io, which only knows the UK. AI Treaty Now uses ZIP codes (phase 4, above).
- The supporters' map is of the UK (`lib/supporters/uk-map.ts`). AI Treaty Now's supporters page has no map until later ("Later", in the phases).
- Who an email is from: "PauseAI UK" at hello@pauseai.uk for broadcasts, policy@pauseai.uk by default, the mail domains `letters.pauseai.uk` and `notify.pauseai.uk`, and `@pauseai.uk` at the end of every message's id. Each becomes the organisation's. AI Treaty Now's emails are from hello@aitreaty.now.
- The CiviCRM import is written for the UK chapter's key and the UK's two lists. AI Treaty Now's uses the US chapter's. It also tells CiviCRM a sign-up came from `pauseai.uk:…`.
- The site names itself "PauseAI UK (https://pauseai.uk)" to Wikidata and the map tiles.

Phases 5 and 6, with texts:

- WhatsApp is PauseAI UK's alone: one number and one community link.
- A text broadcast's cost is shown in pounds, from Meta's price list in pounds.
- A number starting `+447` is taken to be a mobile that can get texts.

Only when an organisation outside the UK gets the part:

- Politicians: the bodies (Commons, Lords, Scottish Parliament, Senedd, NI Assembly) in about 40 files, each with its import, constituencies in about 71, the four nations, parties, salutations, Early Day Motions, Email your MP and the ControlAI imports.
- Press: the survey searches Google News's British edition and sorts coverage as PauseAI UK's, Global's or the US's.
- Events: one Luma calendar, and each event's default owner is a named person's address in the code (`lib/events/owners.ts`).

## Personal data

From phase 3, AI Treaty Now is the controller of its own sign-ups, and this site stores them for it.

- AI Treaty Now has no privacy policy until SMS needs one (phase 6). PauseAI UK's stays as it is.
- `docs/data-protection.md` gains a section for each organisation as a controller, listing what it holds.
- Erasing a supporter erases them from one organisation. If the same person is a supporter of another organisation, they ask that organisation separately.
- The staff pages' words that mention GDPR change for an organisation outside the UK: the erasure page's ("for example a GDPR erasure request", `lib/erasure/copy.ts`) and the notes' ("as they can via GDPR", the notes' `copy.ts`).

### What differs by country

What a site has to ask of a visitor or supporter is a setting of the organisation's country.

| Setting | PauseAI UK | AI Treaty Now |
| --- | --- | --- |
| Cookie banner | shown, and analytics waits for its yes | none. A test fails if a page of AI Treaty Now's shows one |
| Analytics | loads after the banner's yes | none today. If added, it loads without asking |
| Before emailing someone | a tick on the form | nothing: they can unsubscribe |
| What every email carries | an unsubscribe link | an unsubscribe link and its postal address |
| Before texting someone | a tick on the form | a tick for texts alone, with the carriers' wording |
| Privacy policy | has one | none until SMS needs one (phase 6) |

## Open questions

Where there are majorly different ways to do something, the plan gives them as options, with the one it recommends.

Q1. Do California's or other states' own privacy laws ask anything of AI Treaty Now's site that US federal law doesn't? A quick search on 10 Dec 2026, not legal advice, found:

- California's main privacy law (CCPA) generally doesn't apply to non-profits, by the Attorney General's own FAQ (https://oag.ca.gov/privacy/ccpa).
- California's law requiring a privacy policy (CalOPPA) covers sites "operated for commercial purposes". Whether a non-profit's site counts isn't settled in what the search found.
- Colorado's, New Jersey's, Maryland's and Minnesota's privacy laws do cover non-profits, but only past a size: 100,000 of the state's residents a year, or 35,000 in Maryland. AI Treaty Now is far below them.

So nothing found requires a privacy policy, a cookie notice or a way to ask for deletion at AI Treaty Now's size. CalOPPA is the one to ask a lawyer or Nightingale Action about.

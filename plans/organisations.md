# Organisations

The site serves one organisation today, PauseAI UK. AI Treaty Now (aitreaty.now) is the second. The same people run both for now. In the US, AI Treaty Now is fiscally sponsored by Nightingale Action, and uses its legal name, address and tax number. Germany, Sweden and others may follow, up to about ten.

Each organisation gets its own public site, staff pages, supporters and broadcasts. They all run from this one app and one database, and no organisation's staff pages show another's data.

AI Treaty Now needs three things, in this order:

1. The March for an AI Treaty's form keeps each sign-up, where its staff can see them. Today it keeps nothing. This is wanted next week.
2. Its existing supporters are brought in from a file, with Import sign-ups, and it sends them email broadcasts.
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

Every table gains an `org_id` column, and Postgres's row-level security limits each query to one organisation's rows. The two exceptions are `organisations` itself and `staff_accounts`, which holds the staff member ("Staff accounts"). Politicians, press coverage and the looked-up places (`postcode_places`, `named_places`) all belong to an organisation.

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

- Every table has the column, its default and a policy, except `organisations` and `staff_accounts`. The check reads Postgres's own catalogue, so a new table fails until it has all three.
- `site_queries` can read no materialised view directly.
- The `organisations` table holds exactly the ids in the code.
- Only `db.server.ts` imports the database driver, and none of its exports can query without the opening statements.

Migrations run as the database's owner, which the policies don't apply to. A person reviews any migration that copies rows.

### Staff accounts

There is one set of staff accounts. A person logs in with the same Google account at pauseai.uk/staff and at aitreaty.now/staff, and the address decides which organisation they're working in. Being logged in at one address doesn't log them in at the other, because the session's cookie belongs to the address.

`staff_accounts` holds the person, and has no `org_id`. A session belongs to the organisation whose address it was begun at, so an organisation's Accounts page lists, and logs out of, only the sessions there. What a person can open, and when they last logged in and were seen, moves out of `staff_accounts` into a table that belongs to an organisation:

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
- **Remove** on an organisation's Accounts page takes the person off that organisation alone: their ticks there go, and they're logged out. The account itself goes once they're at no organisation. Logging in there again gives them its default, as a first login does.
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
- Phase 6: Postmark's.
- Phase 7: WhatsApp's.
- Phase 8: the SMS service's, which goes straight into the table.

For each service, PauseAI UK's key is pasted in first. Then the code that reads the table is deployed. Once the service is seen working, the variable is deleted from Netlify. On a developer's machine a key can still come from the environment, and fixture builds keep their fake keys.

Keys that every organisation shares stay in the environment: the database's address, Google's login, Anthropic and the schedule's secret. So does CiviCRM's, which only PauseAI UK uses.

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
- An event's own time zone is kept from Luma, and the staff pages show its times in it, naming the zone where it isn't the organisation's: "10:00 GMT-5" at PauseAI UK for one in New York. The public events list shows each event in its own zone, straight from Luma, without naming the zone.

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

Each phase is one or more pull requests.

### Phase 1. Organisations in the database

Built.

### Phase 2. Staff pages and code layout

Built.

### Phase 3a. The march's form keeps its sign-ups

Built.

### Phase 3b. Luma, keys and AI Treaty Now's staff pages

Built.

### Phase 4. States, ZIP codes, the map, Events, and webhooks and health checks at each address

Built.

After it's deployed:

- AI Treaty Now's Luma webhook, in its calendar's settings on Luma, moved from `https://pauseai.uk/api/luma/webhook` to `https://aitreaty.now/api/luma/webhook`.
- A monitor in UptimeRobot for AI Treaty Now's database and jobs, at `https://aitreaty.now/api/health/technical/database-and-jobs` (`docs/operations.md`, "The health checks").

### Phase 5. AI Treaty Now's supporters from a file

AI Treaty Now has 1,865 people who have agreed to hear from it. They aren't imported from CiviCRM: that stays PauseAI UK's alone, with its import, its members and the words about them. They're brought in with Import sign-ups, the part of the staff pages that reads a file of sign-ups (`supporters/import-sign-ups`), which AI Treaty Now gains.

- The people in the file appear in AI Treaty Now's Supporters, joined with anyone who has signed the march's form.
- Nobody is emailed yet.

It's three parts, each a pull request, in this order.

#### 5a. An entry keeps its own answers

Today what a person said on a form is kept in two places. Their entry has one yes or no. What that yes covers, email or texts, is the form's row of the `forms` table, while the form's words are in code. So a new form needs a migration and a change to the code that agree, and a form two organisations use needs a row for each.

Each entry keeps what its person answered instead:

| A form entry | Email | Texts | Texts about events | Its date is when they agreed |
| --- | --- | --- | --- | --- |
| ticked the box on Email your MP | yes | not asked | no | yes |
| left the April march's box unticked, and gave a number | no | no | yes | yes |
| in the upload of the WhatsApp community | not asked | yes | no | no |
| in AI Treaty Now's list | yes | not asked | no | no |

- The `forms` table goes, and so does the entry's one yes or no (`contact_consent`). The migration fills each entry's answers from its form's row, so nobody's permissions change. A test works out everyone's permissions both ways and checks they're the same.
- What a form's tick covers is written once, in `lib/supporters/forms.ts`, beside its words. A new form is a change to the code alone, and belongs to whichever organisation's page uses it.
- One view reads the `forms` table, `consent_answers`. It reads the entry instead, and gives the same rows.
- An opt-out beats the yes of an entry whose date isn't when its person agreed, however old the opt-out. Today that's a setting of the WhatsApp community's form, for texts alone. It becomes true of any such entry, by email too.

Staff notice nothing.

#### 5b. One way to upload

Import sign-ups has two kinds of upload today, paper forms and a WhatsApp group. Each has its own code, from reading the file to writing the rows, and its own questions on the page. The kinds go. Any file goes in the same way, at either organisation:

1. The file, with what each column is imported as: name, email, phone, postcode or ZIP code, town, state, event sign-up, or ignored.
2. About these people:
   - a description, such as "Camden Town flyering", "PauseAI UK Oxford WhatsApp group" or "pauseai.info members in the US". It shows on each person's history, and the page offers the ones used before;
   - what they agreed to: emails, texts, both or neither;
   - the date they signed up, or that it isn't known.
3. The event to register people for, if the file has a column of yeses. Its dates, in the list to choose from and on the import's page, are in the event's own zone, as the Events pages' are.

Then the preview and the import, as today.

| | Today | New |
| --- | --- | --- |
| What staff choose first | paper forms or a WhatsApp group | nothing |
| What the people agreed to | fixed by the kind: emails and texts (paper), or texts (WhatsApp) | what staff tick |
| What a row needs | a name and an email (paper), or a number (WhatsApp) | an email or a number. A name isn't needed |
| Who a row is | its email (paper), or its number (WhatsApp) | its email, or its number if it has no email |
| Where a person is | a postcode on their row (paper), or one town typed for the whole file (WhatsApp) | a postcode or ZIP code, a town and a state, each a column of the file |
| Already in | the same email on forms of the same date (paper), or the same number under the same group's name (WhatsApp) | the same person in an upload with the same description. A longer copy of a list, uploaded under its description, adds the new people alone |
| Held back | a blocked email (paper), or a number that asked to be forgotten (WhatsApp) | either, in any upload |
| The invisible characters WhatsApp's export puts round a number | taken out (WhatsApp) | taken out of any file's numbers |
| The entry's date | the date on the forms (paper), or the moment of the upload (WhatsApp) | the date staff give. If it isn't known, the day of the upload, which the entry says isn't when they agreed |
| Registering for an event | paper only | any upload, for its rows with an email |
| The email to someone with "No bulk emails" | paper only | any upload whose people agreed to emails, at an organisation that has Broadcasts |

Every upload's entries are of one form, `upload`. Its line on a supporter's history is the upload's description, linked to the upload.

The entries of the paper and WhatsApp uploads so far become `upload` too, in the migration, and Paper sign-up and WhatsApp community go as forms. Each upload already has its description: where the forms were collected, or the group's name. What those people can be sent doesn't change, as each entry has its own answers by then (5a). What does:

| For the people of the uploads so far | Today | New |
| --- | --- | --- |
| Their history | "Filled in Paper sign-up · Flyering at Camden Town", or "In the WhatsApp group · PauseAI UK Oxford" | the upload's description, as any upload's |
| Why they're contacted, on their contact preferences | "you signed up on a paper form", or "you joined our WhatsApp community" | an upload's words |
| The WhatsApp badge and filter, and the dashboard's count of WhatsApp | the WhatsApp upload's people and the waiting room's | the waiting room's alone |
| Whose name is the last choice for a supporter's name | one from the WhatsApp upload, or from the waiting room | one from any entry with no email, or from the waiting room |

A row with a number and no email is a WhatsApp member's, or as little known as one, so its name gives way to one the person typed with their email.

The WhatsApp waiting room (`whatsapp-join`) is a feature of its own, and doesn't change.

What goes:

- The choice of kind, and everything that hangs on it: which columns a kind reads, which it can't go in without, and the WhatsApp upload's own code for the preview and the import.
- `signup_uploads.kind`.
- The town typed for a whole file, and `signup_uploads.town`. A file whose people are all in one town has a column saying so. The migration copies the town of PauseAI UK's one WhatsApp upload into its entries' `city`, so its people keep their place.
- The fourth way a supporter is placed, by their WhatsApp group's town, and its words on their page ("from the WhatsApp group Leeds"). They're placed by the town on their entry, as anyone is.
- Paper sign-up and WhatsApp community as forms, with their words, and the history's own line for a WhatsApp group. Nothing in the database names a kind of upload.
- The rule that two supporters with the same number are made one only if it's a UK mobile, and its exception for a number from the WhatsApp community. Two supporters with the same number are one person, whatever the number, at any organisation. On production today that joins four pairs, each one person with two emails and a mobile from abroad, and nobody else shares a number.

A row's town and state are kept in its entry's `city`, as written: "Lexington, Kentucky". No column is added for them.

| A form entry | form | email | phone | city | postcode |
| --- | --- | --- | --- | --- | --- |
| a row of AI Treaty Now's file | `upload` | jane.smith@example.com | +14155550123 | Lexington, Kentucky | |
| a row with a ZIP code | `upload` | sam.jones@example.com | | | 02139 |
| a row of a paper form's file | `upload` | alex.brown@example.com | +447700900123 | | SE15 4AA |

#### 5c. AI Treaty Now's list

AI Treaty Now gains Import sign-ups, and its file is uploaded.

**Places in the US.** A UK town is looked up at postcodes.io. A US one can't be, and AI Treaty Now looks nothing up: its ZIP codes are a list loaded whole from GeoNames, each with its place's name, its state and where it is.

- A ZIP code in a file is read as the march's form reads one (`postalCode()`). One that can't be read is left out, and its row still goes in.
- A town with its state is found in the list of ZIP codes, by the place's name and the state, and put at the middle of that place's codes. It's kept in `named_places`, as a UK town is, so nothing changes in how a supporter is placed. This is the lookup of towns for any country whose postal codes are loaded whole, wherever the town came from: an upload, a form or a Luma event.
- A town that isn't in the list is kept on the entry, and places nobody.

Tried on AI Treaty Now's file, 1,258 of its 1,374 towns are found. Most of the rest are "New York City" (55 rows) and "St. Louis" (10), which GeoNames calls New York and Saint Louis.

**The file.** It has 1,865 rows, and its columns are email, name, phone, city, postal_code, place and state. Its people signed up on pauseai.info, giving the United States as their country.

- That form asks everyone their name, email, country and city. It asks a phone number and a ZIP code only of someone signing up to volunteer, and says nothing of texts beside the number. So staff tick emails for it, and not texts.
- It has no dates, so the date its people signed up isn't known.
- `city` is what each person typed: "NYC", "Lexington, KY". `place` and `state` are the same, tidied: Manhattan, New York; Lexington, Kentucky. Every row with a place has a state, and every state is written in full.
- A file can't have two columns for a town, as it can't have two for an email. So `city` is deleted from the file before it's uploaded, and `place` is its town.
- 418 rows have a ZIP code. 17 of them have lost their leading zero in a spreadsheet, and are put right in the file or left out.
- 491 rows have no state. 39 of them have a ZIP code, which gives one. The rest are without a place.
- 4 email addresses are on two rows each. Both rows of each are held back, as today, until the file has one.

Before it starts: nothing.

### Phase 6. AI Treaty Now's emails

AI Treaty Now gains `supporters/broadcasts` and Admin's Sent emails.

- Broadcasts go through Postmark, from hello@aitreaty.now, on a Postmark server of its own in PauseAI UK's Postmark account.
- Who an email is from becomes the organisation's. Today the code has "PauseAI UK" at hello@pauseai.uk for broadcasts, policy@pauseai.uk as the default sender, the mail domains `letters.pauseai.uk` and `notify.pauseai.uk`, and `@pauseai.uk` at the end of every message's id.
- Every email has an unsubscribe link and AI Treaty Now's postal address, which is its fiscal sponsor's: Nightingale Action, 2108 N St, Ste N, Sacramento CA 95816. US law asks for "a valid physical postal address of the sender" in a commercial email (15 U.S.C. § 7704(a)(5)(A)(iii), https://www.law.cornell.edu/uscode/text/15/7704). The address is part of the organisation's entry in `lib/organisations.ts`.
- The supporters list's lists and what they mean, such as "Everyone who wants to hear from PauseAI UK", become the organisation's.
- The unsubscribe link and the contact preferences page are the existing ones (`/contact-preferences`), served at aitreaty.now in its look.
- The site reads replies to hello@aitreaty.now through Gmail, which that mailbox has to allow once. So AI Treaty Now's `staffDomains` gains aitreaty.now, hello@aitreaty.now is given a staff account there, and someone logs in as it once and connects its Gmail, as AI Treaty Now's.
- Postmark's keys move into `organisation_keys`, for both organisations.
- PauseAI UK's Luma key and webhook secret move there too, pasted into its Keys page and seen to work. Its public pages that read Luma, such as the events list and the march's count, are refactored to read the key from the table, as the build can reach the database (`NETLIFY_DB_URL` is available in builds, https://docs.netlify.com/build/data-and-storage/netlify-database/tooling/). PauseAI UK then stops falling back on the environment for Luma, and `LUMA_API_KEY` and `LUMA_WEBHOOK_SECRET` are deleted from Netlify.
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

WhatsApp becomes one provider ("Texts"), and PauseAI UK's texts work as before. Four things written for WhatsApp in the UK change with it:

- WhatsApp's keys move into `organisation_keys`. Today there's one number and one community link.
- A text broadcast's cost is shown in pounds, from Meta's price list in pounds.
- A number starting `+447` is taken to be a mobile that can get texts. That becomes a question for the phone number library, by country. In the US a mobile can't be told from a landline by its number, so there the provider's refusal is what marks a number as unable to get texts.
- A phone number's link on a supporter's page opens WhatsApp. It opens the organisation's provider.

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
- **Conferences outside the UK.** A conference's events, a place's review and a supporter's sign-ups show each event's time in the organisation's zone. They move to the event's own zone, as the Events pages' are, when an organisation outside the UK gets Conferences.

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

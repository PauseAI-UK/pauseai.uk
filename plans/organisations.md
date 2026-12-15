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
{ id: 2, name: "AI Treaty Now", slug: "ai-treaty-now", origin: "https://aitreaty.now", otherHosts: ["www.aitreaty.now"], country: "US", timeZone: "America/Los_Angeles", staffDomains: ["pauseai.uk"], parts: ["supporters/people", "supporters/import-sign-ups", "outreach/events", "admin/scheduled-jobs", "admin/audit-log", "admin/errors", "admin/accounts", "admin/keys"] }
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

### Phase 5. AI Treaty Now's supporters from a file

Built.

After it's deployed, AI Treaty Now's 1,865 people go in through its Import sign-ups as a bulk upload. Its file's columns are email, name, phone, city, postal_code, place and state. Before it's uploaded:

- `city`, what each person typed, and `place`, the same tidied, are made one column, `place` where a row has one and `city` where it doesn't, as a file can't have two columns for a town;
- the 4 emails that are on two rows each are made one row each, or they're held back.

The phone column is ignored, and the ZIP codes a spreadsheet dropped a leading zero from are put right as they're read.

### Phase 5b. The March for an AI Treaty's count, and Luma's key from the table on every page

AI Treaty Now's march page shows how many have registered on its Luma event, and the faces Luma features, as PauseAI UK's march page does. The count is read with AI Treaty Now's key.

The public pages that read Luma (the events list, the home page's events and the marches' counts) read the key from the table, as every other reader of Luma's key already does. Each names its organisation, so it's still built ahead of time. A key that can't be read leaves Luma out: the home page has no events, a march page no count, and the events list says the events can't be shown.

After it's deployed:

- PauseAI UK's Luma key and webhook secret pasted into its Keys page, and seen to work there.
- The events list, the home page's events and the UK march's count seen working.
- `LUMA_API_KEY` and `LUMA_WEBHOOK_SECRET` deleted from Netlify. A developer's machine and a fixture build still read Luma's key from the environment, for PauseAI UK.

### Phase 6. AI Treaty Now's emails

AI Treaty Now gains `supporters/broadcasts` and Admin's Sent emails.

- Broadcasts go through Postmark, from hello@aitreaty.now, on a Postmark server of its own in PauseAI UK's Postmark account.
- Who an email is from becomes the organisation's. Today the code has "PauseAI UK" at hello@pauseai.uk for broadcasts, policy@pauseai.uk as the default sender, the mail domains `letters.pauseai.uk` and `notify.pauseai.uk`, and `@pauseai.uk` at the end of every message's id.
- An email to AI Treaty Now's staff, such as one about an error or a job that failed, comes from an aitreaty.now address. Today it comes from PauseAI UK's, at `notify.pauseai.uk`, through PauseAI UK's Postmark server.
- Every email has an unsubscribe link and AI Treaty Now's postal address, which is its fiscal sponsor's: Nightingale Action, 2108 N St, Ste N, Sacramento CA 95816. US law asks for "a valid physical postal address of the sender" in a commercial email (15 U.S.C. § 7704(a)(5)(A)(iii), https://www.law.cornell.edu/uscode/text/15/7704). The address is part of the organisation's entry in `lib/organisations.ts`.
- The supporters list's lists and what they mean, such as "Everyone who wants to hear from PauseAI UK", become the organisation's.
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

#### Who AI Treaty Now may email

At AI Treaty Now, anyone who has given it an email can be emailed until they unsubscribe. That includes people known only from Luma, who registered for the march on Luma's own page or follow its calendar.

| What staff notice at AI Treaty Now | Today | New |
| --- | --- | --- |
| Someone from the bulk upload | can be emailed | the same |
| Someone who signed the march's form | can't be emailed, as its tick is for texts | can be emailed, as they gave their email on it |
| Someone who follows its calendar on Luma | a yes to events, which nothing at AI Treaty Now shows | on Updates |
| The lists a broadcast can go to | PauseAI UK's three | one, Updates |
| A supporter's page and the contact preferences page | PauseAI UK's topics | Updates alone |

PauseAI UK sees no change.

Most of the rules need nothing new. CiviCRM's members, the volunteers who joined before 30 June 2026 and the paper forms are each PauseAI UK's own data, so they never give AI Treaty Now's people an answer. Unsubscribing from the newsletter stops events too, at both.

What changes:

- **Each organisation's topics and lists are in its entry** in `lib/organisations.ts`. PauseAI UK has today's three topics and three lists. AI Treaty Now has the newsletter and events topics, by email, and one list, Updates, which a yes to either puts someone on, as "PauseAI UK Updates inc. Luma" is at PauseAI UK. Following its calendar on Luma is a yes to events, as it is at PauseAI UK, so it puts someone on Updates. The topics themselves don't change, so neither do the checks on `opt_outs`, `preference_choices` and `mailings`, and a broadcast to Updates is stored as one to PauseAI UK Updates inc. Luma is.
- **A form's row says whether giving an email on it is a yes to the newsletter**, tick or no tick, as `number_gives_event_texts` says it for a number and event texts. Its reason, `gave-email`, needs its words on a supporter's page and the contact preferences page, beside those of `gave-number` ("Gave it on … for texts about events").

```sql
ALTER TABLE forms ADD COLUMN email_gives_newsletter boolean NOT NULL DEFAULT false;
UPDATE forms SET email_gives_newsletter = true WHERE form = 'march-2027-02' AND org_id = 2;
```

| `forms` | form | yes_email | yes_text | number_gives_event_texts | email_gives_newsletter |
| --- | --- | --- | --- | --- | --- |
| PauseAI UK's April march | `march-2027-04` | true | true | true | false |
| AI Treaty Now's march | `march-2027-02` | false | true | false | **true** |
| AI Treaty Now's bulk upload | `bulk-upload` | true | false | false | false |

`consent_answers` gains one branch, a yes to the newsletter by email for each entry of a form with it, with the reason `gave-email`.

Left for phase 8: a number given to Luma by someone who follows the calendar is a yes to event texts. In the US a text needs its own tick, so before AI Treaty Now texts, that rule becomes its form's or its organisation's too.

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
- **Paper sign-ups outside the UK.** An organisation gains paper sign-ups on Import sign-ups with a row of `forms` for `paper-signup`, a yes to email and texts as PauseAI UK's is. The email to someone with "No bulk emails" names PauseAI UK, comes from its address and links to its contact preferences page, so it becomes the organisation's after phase 6 makes its sender and that page its own. The paper upload's list of the columns a file takes names a postal code and a region as the country does, as a bulk upload's does.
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

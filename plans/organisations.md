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
| Logging in               | a @pauseai.uk Google account                             | a Google account at the organisation's own domain. Someone who works for two organisations has two staff accounts     |
| How staff pages look     | PauseAI UK's orange and logo                             | the same pages in each organisation's colour, with its logo                                                     |
| Parts of the staff pages | every organisation would have all of them                | each organisation has only the parts it uses. AI Treaty Now starts with Supporters' People                                |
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
{ id: 1, name: "PauseAI UK", origin: "https://pauseai.uk", otherHosts: ["www.pauseai.uk"], country: "GB", staffDomain: "pauseai.uk", parts: "all" }
{ id: 2, name: "AI Treaty Now", origin: "https://aitreaty.now", otherHosts: ["www.aitreaty.now"], country: "US", staffDomain: "aitreaty.now", parts: ["supporters/people"] }
```

`origin` is the organisation's primary address. The code redirects a
request to any of its `otherHosts` to the same page at the primary
address. Netlify only does this for the site's one primary domain,
pauseai.uk. `www.aitreaty.now` doesn't work today, because its
certificate doesn't cover it, so it also needs adding in Netlify.

`staffDomain` is the email domain an organisation's staff accounts must
have. Only a Google account at that domain can log in to its staff
pages, as only @pauseai.uk accounts can today.

A request's organisation comes from the address it was made to, which
`lib/site-hosts.ts` already works out. A scheduled job's run and a
webhook's call each carry their organisation's id.

## Database tables

There is one set of tables. Every table gains an `organisation_id`
column, and Postgres's row-level security limits each query to one
organisation's rows.

Every table gets the column, with no exceptions but `organisations`
itself. Politicians and press coverage belong to an organisation. So do
`postcode_places` and `named_places`, which keep where each postcode and
town is once it's been looked up. Each organisation keeps its own,
looked up for its own country.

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
The default of 1 gives every existing row to PauseAI UK. The migration
then changes the default to the organisation the transaction is set to:

```sql
ALTER TABLE supporters
  ALTER COLUMN organisation_id SET DEFAULT current_setting('app.organisation')::smallint;
```

So the site's `INSERT` statements don't name the column, and Postgres
fills it in. An insert with no organisation set fails. Two kinds of
statement do change:

- An upsert names a unique key, and the key gains the organisation:
  `ON CONFLICT (email)` becomes `ON CONFLICT (organisation_id, email)`.
- A migration that inserts rows runs with no organisation set, so it
  names the organisation itself.

| `supporters`                | Today    | After                     |
| --------------------------- | -------- | ------------------------- |
| an existing row             | `id` 812 | `id` 812, organisation 1  |
| Jane signs the march's form | none     | `id` 9001, organisation 2 |
| Jane also joins PauseAI UK  | none     | `id` 9002, organisation 1 |

Jane is two separate supporters. The code that joins records into one
supporter, by matching email or phone, only ever joins records of the
same organisation. A test checks that the same email in two
organisations stays two supporters. If she unsubscribes from one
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

CI checks:

- Every table but `organisations` has the column, its default and a
  policy. The check reads Postgres's own catalogue, so a new table fails
  it until it has all three.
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
| What do the opening statements cost? | Almost nothing when the three are sent together, which Postgres.js does in one trip: one lookup took 0.75ms, beside 0.65ms without them. Sent one at a time they cost two extra trips, 1.8ms |
| Is the first use of a query slower? | Yes, by one trip, once per connection, as its statement is prepared |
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

An organisation's parts are defined with the staff tree that permissions
and notifications already use (`lib/staff-sections.ts`). The tree has
four sections (Supporters, Politicians, Outreach, Admin), and each
section has parts, such as Supporters' People, Campaigns and Broadcasts.

An organisation lists what it has in the same way an admin ticks what a
person can open. An entry is a section, which means every part in it, or
one part, such as `supporters/people`. PauseAI UK has every section. AI
Treaty Now starts with `supporters/people`, and gains
`supporters/broadcasts` in phase 4.

That one list decides:

- what's in the organisation's sidebar;
- which sections and parts an admin can tick for its staff;
- which notifications its staff can get, as each kind of notification
  belongs to a part;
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

Each phase is one or more pull requests. The database work comes before
the form, so the form's sign-ups go straight into the real tables.
Phases 1 to 3 are all needed for the form to open.

### Phase 1. Organisations in the database

Adds `lib/organisations.ts` and the `organisations` table. Every table gets the column and policy. Adds the role, the opening statements in `db.server.ts` and the CI checks. Staff accounts belong to an organisation. Each scheduled job's run and each webhook's call carries an organisation. PauseAI UK is the only organisation with data, and nobody sees a change.

`query()` sends its opening statements, the query and the commit together, so they make one trip. `transaction()` uses Postgres.js's `begin()` today, which waits after `BEGIN`, so its opening statements go with the transaction's first query. Query times in production are measured before and after.

It changes `staff_accounts` like this, besides adding the column:

- Its primary key becomes `(organisation_id, email)`.
- Its check that an email ends @pauseai.uk becomes a check against the
  organisation's own domain.

Before it starts:

- The materialised view `supporters_list`, read through a view that
  keeps to the organisation, is tried on a Netlify preview.

### Phase 2. Code layout, and organisations in the storyboard

The sites' folders, the themes and the parts. Nobody sees a change except the colour and logo on staff pages.

The storyboard can visit as an organisation's address, where today its server only answers as every site at once. New flows show:

- aitreaty.now's home page being the march, and an address it hasn't got being its 404;
- AI Treaty Now's staff pages in its colour and with its logo, with only its parts in the sidebar;
- one organisation's staff not seeing another's data.

Before it starts:

- AI Treaty Now's logo and accent colour for the staff pages.

### Phase 3. The march's form

The form keeps sign-ups, behind Turnstile, as AI Treaty Now's form entries. The existing supporters code turns them into AI Treaty Now's supporters. aitreaty.now/staff has a login and the existing Supporters list and supporter pages. Every other staff page is a 404 there, because People is AI Treaty Now's only part so far. Its supporters have no place on the map yet, as the lookups of postcodes and towns only know the UK.

The storyboard gets a flow of someone signing up on the march's page, and an AI Treaty Now staff member seeing them in Supporters.

The form's tick box becomes one for texts alone, beside the phone field, unticked to start with, and the phone number stays optional. Email needs no tick: US law lets an organisation email someone until they unsubscribe. Texts do need consent, so the form asks for it from its first day, in the way SMS will need (Q11). The existing `forms` table already says what a form's tick means, so this form's row says texts and not email.

The words by the box are what US carriers expect, written by a person: who the texts are from, that message and data rates may apply, how often they come, and that replying STOP ends them.

The form links to no privacy policy, as today (Q12).

Before it starts:

- A Google account at aitreaty.now exists for its first admin (Q3),
  and Google's login accepts aitreaty.now as an address to return to.
- `www.aitreaty.now` is added in Netlify.
- Turnstile's key accepts aitreaty.now.
- Decided: whether the site has a cookie banner or analytics (Q10).

### Phase 4. AI Treaty Now's imports and emails

Its own Admin pages. Its keys and settings page. The import from its CiviCRM, and email broadcasts through Gmail. Every email has an unsubscribe link and AI Treaty Now's postal address, which is part of its entry in `lib/organisations.ts`. The unsubscribe link and the contact preferences page are the existing ones (`/contact-preferences`), served at aitreaty.now in its look, with its one topic. Postcodes and towns are looked up by a service chosen for the organisation's country, so US ZIP codes and cities get a place. A US supporter's page shows their state and ZIP code, and staff can filter supporters by state.

A ZIP code is kept where a UK postcode is, in the `postcode` column of the form entry or CiviCRM contact it came from. The state is never stored on the person. It's worked out from the ZIP code each time, as a UK supporter's nation is from their postcode. `postcode_places` and `named_places` have a `country` column that holds the UK nation today. It's renamed `region`, and holds the state for a US organisation. The supporters list's filter is labelled "Nation" or "State" by the organisation's country.

Who may be sent what is worked out in the database today, by the views `consent_answers`, `consent_stops` and `contact_permissions`. Their rules are PauseAI UK's, written into the SQL:

- the three topics (newsletter, events, volunteering), which are also in the check constraints of `opt_outs`, `preference_choices` and `mailings`;
- a CiviCRM member gets the newsletter unless they've unsubscribed;
- unsubscribing from the newsletter stops events too;
- following the Luma calendar counts as a yes to events;
- a volunteer who joined before 30 June 2026 can be texted.

With the organisation column these views already keep to one organisation's rows, but they'd apply PauseAI UK's rules to them. This phase makes the topics and the rules each organisation's own, so AI Treaty Now can have its own and the US rules for email. AI Treaty Now starts with one topic, Updates. How the rules are stored is still to be designed.

Before it starts:

- AI Treaty Now's CiviCRM key.
- A mailbox at aitreaty.now to send from, connected to Gmail.
- AI Treaty Now's postal address.
- A service chosen to look up US ZIP codes and cities.

### Phase 5. Text providers

WhatsApp becomes one provider. PauseAI UK's texts work as before.

Before it starts: nothing.

### Phase 6. SMS

SMS is added as a second provider, for AI Treaty Now.

Before it starts:

- A service chosen to send SMS (Q7).
- AI Treaty Now exists as a legal organisation, with a US tax number.
- The sending number is registered with the US carriers. The SMS
  service submits it, with what the texts are for, sample messages and
  how people opt in. It can take from days to a few weeks, and has a
  one-off fee and a monthly one.
- A privacy policy, if the registration asks for one (Q12).
- Decided: the consent texts need (Q11).

## Personal data

From phase 3, AI Treaty Now is the controller of its own sign-ups, and
this site stores them for it.

- AI Treaty Now has no privacy policy, if the US doesn't need one
  (Q12). PauseAI UK's stays as it is, and is the only one to maintain.
- `docs/data-protection.md` gains a section for each organisation as a
  controller, listing what it holds.
- Erasing a supporter erases them from one organisation. If the same
  person is a supporter of another organisation, they ask that
  organisation separately.
- The staff pages' words that mention GDPR change for an organisation
  outside the UK: the erasure page's ("for example a GDPR erasure
  request", `lib/erasure/copy.ts`) and the notes' ("as they can via
  GDPR", the notes' `copy.ts`).

### What differs by country

What a site has to ask of a visitor or supporter becomes a setting of
the organisation's country. Each of these needs deciding for the US:

| Setting | PauseAI UK | AI Treaty Now |
| --- | --- | --- |
| Cookie banner and analytics | analytics waits for the banner's yes | to decide (Q10). Today it has neither |
| Before emailing someone | a tick on the form | nothing: they can unsubscribe |
| What every email carries | an unsubscribe link | an unsubscribe link and its postal address |
| Before texting someone | a tick on the form | a tick for texts alone, with the carriers' wording (Q11) |
| Privacy policy | has one | none, if the US doesn't need one (Q12) |

## Open questions

Each question gives what the plan assumes until it's answered.

Q1. Will anything ever need to be shared between organisations? The plan
assumes not.

Q2. Does someone who works for two organisations have a separate staff
account at each, to log in to each one's staff pages? The plan assumes
yes, at each organisation's own domain.

Q3. Which Google Workspace holds aitreaty.now's accounts? It could be
added to PauseAI UK's as a second domain for now, or have its own from
the start. The plan assumes PauseAI UK's first and its own later. The
login accepts each organisation's domain either way. Phase 3's staff
page can't be used until one aitreaty.now account exists.

Q4. Does AI Treaty Now send email through Gmail only at first, with
Postmark added later? The plan assumes yes.

Q5. When someone signs up on the march's form, what checks the sign-up
is real? Turnstile keeps out bots. A confirmation email, with a link the
person clicks, proves the address is theirs. The form could use either
or both. The plan assumes Turnstile alone, with no email.

Q6. Does the march have a Luma event that the form should add people to?
The plan assumes not, so the sign-up is only kept on this site.

Q7. Which service sends SMS? Not looked into yet.

Q8. Netlify may limit a function's environment variables to 4 KB in
total. This hasn't been checked. It doesn't matter if each organisation's
keys are in the database.

Q9. Should the march's form ask for state and ZIP code up front? Today
it asks for a city and a ZIP code, both optional, and not a state. A
state can be worked out from a ZIP code, but not from a city alone.

Q10 to Q12 are about US rules. What each says I believe is from
my own knowledge and unverified, so each needs checking by someone
qualified before it's decided.

Q10. Does AI Treaty Now's site show a cookie banner, and does it load
analytics? I believe the US needs no banner, so analytics could load
without asking. Today the site has neither.

Q11. What consent do texts need? I believe there are three layers. The
federal law (TCPA) requires consent before texting. Marketing texts need
it in writing with set wording, and I'm not sure whether a non-profit's
campaign texts count as marketing or fall under a lighter standard. The
carriers' own rules require the sending number to be registered. Some
states, such as Florida, Oklahoma and Washington, add stricter rules of
their own, such as hours when texts can't be sent.

Q12. Can AI Treaty Now go without a privacy policy? I believe one isn't
clearly required of a US non-profit, and the plan assumes it has none.
SMS may change that: I believe the US carriers ask for a privacy
policy's address when a sending number is registered.

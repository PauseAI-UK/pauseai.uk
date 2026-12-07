# One tree for the staff site

## The idea

Every staff page goes into one tree: four sections, each with a few parts. That one tree is used for four things.

- **The sidebar.** Sections are its headings and parts are its links.
- **The URLs.** Every page's address starts `/staff/<section>/<part>/`.
- **The permissions.** An admin ticks sections or parts for each person.
- **The notifications.** Each kind of notification belongs to one part.

| Section | Part | URL | Notifications that belong to it |
|---|---|---|---|
| Supporters | Supporters | `/staff/supporters/people` | |
| | Campaigns | `/staff/supporters/campaigns` | Replies to a campaign's letters |
| | Broadcasts | `/staff/supporters/broadcasts` | Replies to a broadcast, a broadcast waiting or stopped, WhatsApp's news about a template or our number |
| | Blocked addresses | `/staff/supporters/blocked-addresses` | |
| | Import sign-ups | `/staff/supporters/import-sign-ups` | |
| | Waiting room | `/staff/supporters/waiting-room` | People to check |
| Politicians | Politicians | `/staff/politicians/people` | |
| | Asks | `/staff/politicians/asks` | |
| | Mailings | `/staff/politicians/mailings` | Replies to a mailing |
| | Correspondence | `/staff/politicians/correspondence` | Mail the inbox couldn't place |
| | Addresses to fix | `/staff/politicians/addresses-to-fix` | A politician's address is blocked |
| Outreach | Events | `/staff/outreach/events` | An event needs tagging |
| | Conferences | `/staff/outreach/conferences` | People are waiting for a place or a bed |
| | Press | `/staff/outreach/press` | Finds to judge |
| Admin | Scheduled jobs | `/staff/admin/scheduled-jobs` | A job failed or is held, a shared inbox is disconnected |
| | Sent emails | `/staff/admin/sent-emails` | |
| | Audit log | `/staff/admin/audit-log` | |
| | Errors | `/staff/admin/errors` | An error on the site |
| | Staff accounts | `/staff/admin/accounts` | |

A part holds its list and every page reached from it, such as a campaign's page and the page for editing it. Two placements aren't obvious:

- A supporter's page is in Supporters, and so is the list of their letters. Each letter's own page is in Campaigns, at `/staff/supporters/campaigns/letters/123`.
- A one-off email thread with a politician is in Correspondence, at `/staff/politicians/correspondence/one-off/123`.

The dashboard (`/staff`) and Your account (`/staff/me`) are outside the tree. Anyone who is logged in can open them.

## An example

Jane is an admin. Sam runs the waiting room and the events. Alex logged in for the first time today.

| Person | Ticked for them | Their sidebar shows |
|---|---|---|
| Jane | All four sections | Everything |
| Sam | Waiting room, Events, Press, Asks | Those four links, under Supporters, Politicians and Outreach |
| Alex | Press, Asks | Those two links, under Politicians and Outreach |

- In the waiting room, each person's name links to their supporter page. When Sam clicks one, Sam gets a page that says Sam can't open Supporters, and that Jane can change that, with a link to email her.
- On Your account, Sam chooses which notifications to get for Waiting room, Events and Press. Alex is offered Press only.
- Jane unticks Events for Sam. Sam stops getting notifications about events. A month later Jane ticks it again, and Sam's notifications are as Sam left them.

## The rules

### Who can open a page

1. A tick on a part lets the person open the pages in that part.
2. A tick on a section lets them open every part in it, including a part added later.
3. Nothing else gives access. An admin is whoever has Staff accounts ticked. An admin who needs another section ticks it on their own account.
4. A new account starts with Press and Asks ticked.
5. The last person with Staff accounts ticked can't have it unticked.

### What a page shows

1. A page shows the same thing to everyone who can open it.
2. A link is always shown. If the person can't open the page it leads to, they get a page that names the part they need and lists the admins, each with a link to email them.
3. The sidebar shows only the parts the person can open.
4. There is one limit. A supporter's letter to a politician shows the supporter's name and their words only on pages in the Supporters section. On Politicians pages, such as a politician's own page, the line says "Constituent wrote" where it would have said "Phil Smith wrote". It still gives the letter's campaign, date and status and the politician's replies, and links to the letter. That is the same for all staff, admins included. A campaign's letter always goes to the writer's own MP, so "constituent" is always true.

### Who gets a notification

1. On Your account, the Notifications card has a row for each part that has notifications, under its section's heading, with a tick for "All" and a tick for "Email". A section the person has as a whole has a tick for "All" on its heading too. Ticking it covers every part in the section, including a part added later, and greys out their ticks, as a section's tick does on the Permissions card. Without a tick for "All", the person is notified only about what they watch. They are offered only the parts they can open.
2. A person gets a notification if they chose "All" for its part, or if they are watching the thing it's about, such as a mailing they sent.
3. In both cases they get it only while they can open its part.
4. Unticking a part for someone doesn't delete their choices or what they watch. Those stop having any effect, and work again if the part is ticked again.
5. Every part with notifications must have someone who chose "All" and can open it. The site refuses a change that would leave a part with nobody.

## What changes for staff

| Today | After |
|---|---|
| Two permissions, `supporters` and `admin` | A tick for each section and each part |
| The waiting room comes only with every supporter page | It has a tick of its own |
| An admin can open every page | An admin can open what is ticked for them |
| A first login can open the politicians pages, the events pages and Scheduled jobs | A first login can open Press and Asks |
| Some pages hide supporters' names, letters and sign-ups from staff without `supporters` | No page hides anything from one person and shows it to another |
| A politician's page and Correspondence name who wrote each supporter's letter, for staff with `supporters` | They say "Constituent wrote" to everyone. The name is on the letter's page |
| A page you can't open sends you to the dashboard | It tells you which part you need and who can give it |
| Notifications are in seven categories | Each kind belongs to a part. Eleven parts have some |
| "Address blocked" goes to the campaigns or mailings people | It goes to the Addresses to fix people |
| Mail the inbox couldn't place goes to the "technical" people | It goes to the Correspondence people |
| Losing a permission deletes your notification choices for it | Nothing is deleted |
| Most pages' URLs, such as `/staff/campaigns` and `/staff/letters/123` | They change. Nothing redirects, so links in old notification emails stop working |

## Building it

### What's stored

| Table | One row is | What changes |
|---|---|---|
| `staff_accounts` | A staff account. `permissions` is the list of sections and parts ticked for it | The names in the list. A new account's list is Press and Asks |
| `deals_with` | One person choosing "All" for one section or part | `category` is renamed `part` |
| `not_emailed` | One person choosing not to be emailed about one section or part | `category` is renamed `part` |
| `staff_nav_seen` | When one person first saw one part in the sidebar | `page` holds the part's name |
| `watchers` | One person watching one mailing, broadcast, campaign or conference | Nothing |

A section is stored as its name, and a part as `section/part`. For the example above:

| `staff_accounts.email` | `permissions` |
|---|---|
| `jane.smith@pauseai.uk` | `{admin,outreach,politicians,supporters}` |
| `sam.jones@pauseai.uk` | `{outreach/events,outreach/press,politicians/asks,supporters/waiting-room}` |
| `alex.lee@pauseai.uk` | `{outreach/press,politicians/asks}` |

| `deals_with.email` | `part` |
|---|---|
| `jane.smith@pauseai.uk` | `admin` |
| `sam.jones@pauseai.uk` | `supporters/waiting-room` |

Whether someone can open a part is the same test in every query. For the waiting room it is `permissions && ARRAY['supporters/waiting-room', 'supporters']`.

The tree is written once, in `lib/staff-sections.ts`, with the part each kind of notification belongs to. The database has no list of its own, so a new sidebar page needs no migration. Who is an admin isn't stored either. It is whoever can open `admin/accounts`.

### The migration

| An account with | Gets | Why |
|---|---|---|
| `admin` | All four sections | It can open every page today |
| `supporters` | Supporters, Politicians and Outreach | It can open every page but the admin ones today |
| Neither | Press and Asks | The same as a new account |

An account with neither loses the politicians pages, the events pages and Scheduled jobs on the day this ships, until an admin ticks what it needs.

Each choice of "All" for a category becomes "All" for the parts that category's notifications now belong to. If that leaves a part with nobody who can open it, every admin is set to "All" for it.

```sql
ALTER TABLE staff_accounts DROP CONSTRAINT staff_accounts_permissions_check;
UPDATE staff_accounts SET permissions = CASE
  WHEN 'admin' = ANY(permissions) THEN ARRAY['admin', 'outreach', 'politicians', 'supporters']
  WHEN 'supporters' = ANY(permissions) THEN ARRAY['outreach', 'politicians', 'supporters']
  ELSE ARRAY['outreach/press', 'politicians/asks'] END;
ALTER TABLE staff_accounts ALTER COLUMN permissions SET DEFAULT '{outreach/press,politicians/asks}';

CREATE TEMP TABLE became (category text, part text) ON COMMIT DROP;
INSERT INTO became VALUES
  ('campaigns', 'supporters/campaigns'), ('campaigns', 'politicians/addresses-to-fix'),
  ('mailings', 'politicians/mailings'), ('mailings', 'politicians/addresses-to-fix'),
  ('broadcasts', 'supporters/broadcasts'), ('waiting-room', 'supporters/waiting-room'),
  ('events', 'outreach/events'), ('events', 'outreach/conferences'), ('press', 'outreach/press'),
  ('technical', 'admin/errors'), ('technical', 'admin/scheduled-jobs'), ('technical', 'politicians/correspondence');

ALTER TABLE deals_with DROP CONSTRAINT deals_with_category_check;
ALTER TABLE deals_with RENAME COLUMN category TO part;
INSERT INTO deals_with (email, part) SELECT d.email, b.part FROM deals_with d JOIN became b ON b.category = d.part
  ON CONFLICT DO NOTHING;
DELETE FROM deals_with WHERE part IN (SELECT category FROM became);

ALTER TABLE not_emailed DROP CONSTRAINT not_emailed_category_check;
ALTER TABLE not_emailed RENAME COLUMN category TO part;
INSERT INTO not_emailed (email, part) SELECT n.email, b.part FROM not_emailed n JOIN became b ON b.category = n.part
  ON CONFLICT DO NOTHING;
DELETE FROM not_emailed WHERE part IN (SELECT category FROM became);

INSERT INTO deals_with (email, part)
SELECT a.email, p.part FROM staff_accounts a CROSS JOIN (SELECT DISTINCT part FROM became) p
WHERE 'admin' = ANY(a.permissions) AND NOT EXISTS (
  SELECT 1 FROM deals_with d JOIN staff_accounts o ON o.email = d.email
  WHERE d.part = p.part AND o.permissions && ARRAY[p.part, split_part(p.part, '/', 1)])
ON CONFLICT DO NOTHING;
```

It also renames each `staff_nav_seen.page` to its part, so nobody sees the "new" tag beside a page they've already seen. I ran all of it on a scratch database with one account of each kind, and it gave the results in the table above.

### In the code

- Every page, download and button says which part it belongs to when it checks who is logged in. Today that check can be written without saying what's needed, which lets in anyone logged in. It won't be possible to write it that way, and a test fails if a page names a part other than its folder's.
- A button used on pages in two parts checks the part of the thing it changes. A note on a supporter needs Supporters, and a note on a politician needs Politicians. Unblocking a politician's address needs Addresses to fix, and unblocking any other address needs Blocked addresses.
- Searching Correspondence by name doesn't match the supporter who wrote a letter, because a match would show that they wrote it.

### Two pull requests

1. **The tree.** Pages move to their new URLs, and the sidebar, the notifications and the access checks all name parts. Each part still needs what it needs today (`supporters`, `admin` or nothing), so nobody's access changes. It includes the migration for `deals_with`, `not_emailed` and `staff_nav_seen`.
2. **The permissions.** Ticks for sections and parts, the new accounts form, the page that explains you can't open a page, and the migration for `staff_accounts`. It removes the checks inside pages.

### Data protection

The site collects nothing new and uses nothing in a new way, so the privacy policy and erasure don't change. More staff may see supporters' details, each because an admin ticked a part for them. `docs/data-protection.md` is updated to describe the ticks as the safeguard, with supporters' names and words on their letters kept to Supporters pages. Its storyboard check becomes: a new account can open only the dashboard, Your account, Press and Asks, and none of those holds a supporter's name or email.
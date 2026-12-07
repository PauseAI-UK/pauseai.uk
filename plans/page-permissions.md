# Permissions that open pages

A permission opens a page, or a few. A page checks it once, when it opens, and shows everything on it to whoever got in.

Today there are two permissions, and `supporters` means something wider than pages: "may see supporters' details". The pages that anyone can open check it again inside, and hide names, letters and sign-ups from staff without it. That makes it all or nothing. Nobody can be given the waiting room without every supporter page.

Staff who run the WhatsApp groups or Luma see supporters' details there already. So the site stops hiding parts of a page, and an admin decides who gets each page.

## What staff notice

| | Today | New |
|---|---|---|
| Permissions | Two, `supporters` and `admin` | Seven, each opening a page or a few |
| Giving someone the waiting room | Gives them every supporter page | A tick of its own |
| A first login | Opens Politicians, Asks, Mailings, Emails, Addresses to fix, Events, Conferences, Press and Scheduled jobs | Opens Press and Asks, and nothing else until an admin gives it pages |
| A page you haven't been given | Sends you to the staff home, without saying why | Says you don't have the page, names the permission that opens it, and lists the admins, each with a link to email them |
| A page anyone can open | Hides supporters' names, words and sign-ups from staff without `supporters` | Shows everything to whoever has the page |
| A link to a page you haven't been given | Hidden | Shows, and leads to the page that says you don't have it |
| Losing a permission | Takes you off the notification categories it opened, but you go on watching what it opened | Stops you watching what it opened too |

## The permissions

Every staff page is in this table. A page comes with the pages under it.

| Permission | Pages it opens | Notification categories it lets you take |
|---|---|---|
| none needed | The staff home and its dashboard, Your account, Press, Asks (adding and editing asks too, as today) | press |
| `waiting-room` | Waiting room | waiting-room |
| `broadcasts` | Broadcasts | broadcasts |
| `supporters` | Supporters (a supporter's page and their letters, erasing them, the download), Blocked addresses, Sign-up upload | |
| `campaigns` | Campaigns (a campaign, its letter, editing it), and each supporter's letter's page | campaigns |
| `politicians` | Politicians, Mailings, Emails (and one-off threads), Addresses to fix | mailings |
| `events` | Events, Conferences (a conference's review and download too) | events |
| `admin` | Scheduled jobs, Sent emails, Changes, Errors, Accounts | technical |

Two permissions bring others with them. On the accounts form, a permission brought with another shows ticked and can't be unticked.

- `admin` brings every other, as today.
- `campaigns` brings `politicians`. Campaigns is the more private of the two, as it holds supporters' letters. And its notifications need it: "address blocked" is a campaigns notification that waits on Addresses to fix, a Politicians page.

Every other permission stands alone. So someone with `supporters` and not `campaigns` sees the list of a supporter's letters, and each letter's link leads to the page that says they don't have it.

The dashboard's numbers stay open to everyone logged in. They're totals, with nobody's name. A tile links to its list only for someone who can open it, as today.

### Notifications and watching

Both keep today's rule, that nothing is yours that you couldn't open.

- **Categories.** Someone can take a category only if they can open the page of every kind of notification in it (`lib/accounts/deals-with.ts`). The last column above is what that works out to.
- **Watching.** A watcher is copied on emails about what they watch, and its notifications count as theirs. Today, losing a permission leaves the watches it allowed. Instead it stops them, as it takes the person off its categories. A mailing to politicians needs `politicians`, a broadcast `broadcasts`, a campaign `campaigns` and a conference `events`.

## What the pages stop hiding

Each of these checks `supporters` inside the page today. The checks go, with the words that stand in for what's hidden ("Only staff who can see supporters…").

| Page | Opened by | Hidden today from staff without `supporters` |
|---|---|---|
| A politician's page | `politicians` | Who wrote each supporter's letter and the link to it, supporters' own emails in a letter's thread, and one-off threads with someone else in them |
| Emails, and its download | `politicians` | Supporters' letters, and one-off threads with someone else in them |
| A one-off thread | `politicians` | The thread, when someone other than us and the politician is in it |
| Addresses to fix | `politicians` | The link to each letter held for an address |
| Events | `events` | Each event's hosts |
| An event's page | `events` | Its guests on Luma, and the button to email those going |
| A conference's page | `events` | Its sign-ups, and the button to email everyone going |
| A conference's review | `events` | Who's waiting for a place or a bed, with Approve and Decline |
| A conference's download | `events` | All of it |

Two actions are shared by pages that different permissions open. Each checks the permission of the page it's used on:

- a note, which is on a supporter (`supporters`) or a politician (`politicians`);
- unblocking an address, which is a politician's on Addresses to fix (`politicians`), or anyone else's on Blocked addresses (`supporters`).

## The table

`staff_accounts.permissions` is the list of permissions an account was given, in alphabetical order. That doesn't change. The names it may hold do:

| | Today | New |
|---|---|---|
| `staff_accounts_permissions_check` | `admin`, `supporters` | `admin`, `broadcasts`, `campaigns`, `events`, `politicians`, `supporters`, `waiting-room` |

`supporters` keeps its name and means less: the Supporters pages, not every page with a supporter on it.

Three things aren't stored, and are worked out from that list each time:

- which pages a permission opens (`lib/staff-sections.ts`);
- which permissions it brings (`held()` in `lib/accounts/permissions.ts`);
- which notification categories someone can take.

### What the migration gives each account

Those with `supporters` or `admin` keep every page they open today. Those with neither get nothing. On the day it ships they keep Press and Asks, and lose Politicians, Mailings, Emails, Addresses to fix, Events, Conferences and Scheduled jobs, as those pages stop hiding supporters' details. An admin then gives pages to whoever needs them.

| Account | Today | New |
|---|---|---|
| `jane.smith@pauseai.uk` | `{admin}` | `{admin,broadcasts,campaigns,events,politicians,supporters,waiting-room}` |
| `sam.jones@pauseai.uk` | `{supporters}` | `{broadcasts,campaigns,events,politicians,supporters,waiting-room}` |
| `alex.lee@pauseai.uk` | `{}` | `{}` |

An account left with none can't deal with mailings or events any more, or watch anything. So for each such account the migration:

- takes it off the mailings and events categories. Every category must have someone dealing with it (`leavesNobody()`), so one this leaves with nobody gets every admin;
- stops everything it watches.

```sql
ALTER TABLE staff_accounts DROP CONSTRAINT staff_accounts_permissions_check;

UPDATE staff_accounts SET permissions = ARRAY(
  SELECT p FROM unnest(
    ARRAY['broadcasts', 'campaigns', 'events', 'politicians', 'supporters', 'waiting-room']
    || CASE WHEN 'admin' = ANY(permissions) THEN ARRAY['admin'] ELSE '{}' END
  ) p ORDER BY p)
WHERE permissions && ARRAY['supporters', 'admin'];

ALTER TABLE staff_accounts ADD CONSTRAINT staff_accounts_permissions_check
  CHECK (permissions <@ ARRAY['admin', 'broadcasts', 'campaigns', 'events', 'politicians', 'supporters', 'waiting-room']);

DELETE FROM deals_with d USING staff_accounts a
WHERE a.email = d.email AND a.permissions = '{}' AND d.category IN ('mailings', 'events');

INSERT INTO deals_with (email, category)
SELECT a.email, c.category FROM staff_accounts a CROSS JOIN (VALUES ('mailings'), ('events')) c (category)
WHERE 'admin' = ANY(a.permissions)
  AND NOT EXISTS (SELECT 1 FROM deals_with d WHERE d.category = c.category);

DELETE FROM watchers w USING staff_accounts a WHERE a.email = w.email AND a.permissions = '{}';
```

Run on a scratch database with an account of each kind, this gave the rows above.

## Data protection

No new data and no new use, so the privacy policy and erasure don't change. More staff may see supporters' details than before, each because an admin gave them a page. `docs/data-protection.md` changes to say so:

- where it names "the `supporters` permission on every page with supporter data" as a safeguard, it names a permission for each page, given by an admin;
- its storyboard check gets simpler. Logged in with no permissions, every staff page is the one that says you don't have it, except the staff home, Your account, Press and Asks, and those four hold no supporter's name or email;
- its line about admins without `supporters` goes, as `admin` already brings `supporters`.

## The work

- The permissions (`PERMISSIONS`), which brings which (`held()`, `heldSql()`), and the accounts form's name for each and what it opens, as placeholders.
- `lib/staff-sections.ts` says which permission opens each page. Each page and action says which page it belongs to, not which permission it needs, so regrouping the permissions later is that one table and a migration. There are about 230 such checks.
- `requireStaff()` always takes the page. Today it can be called with nothing, which lets in anyone logged in, so a check someone forgot to fill in would open a whole page to a first login. The four open pages (the staff home, Your account, Press, Asks) name themselves like any other, and `lib/staff-sections.ts` says they need no permission. The types refuse a call without a page, and `tests/checks/staff-auth.test.ts` fails on one.
- The page that says you don't have a page, in place of the redirect (`lib/accounts/auth.server.ts`).
- The checks inside pages go, with what they hid and the queries that left supporters out.
- A change of permissions stops the watches it no longer allows, where it calls `keepDealsWithin()`.
- Who a notification is emailed to (`EMAIL_TO` in `lib/email/notify.server.ts`) has its own copy of "admin opens every page". It reads the permissions an account holds, those brought with another too, from the one place that says so.
- `permissions.spec.ts` drives the new check, the page that says you don't have one, and an account with one permission.
- `docs/development.md` ("Staff accounts"), `docs/testing.md` and `docs/data-protection.md`.

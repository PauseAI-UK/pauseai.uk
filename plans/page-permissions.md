# Permissions that open pages

## What staff notice

| | Today | New |
|---|---|---|
| Permissions | Two: `supporters` and `admin` | Seven, each opening a page or a few (below) |
| A first login | Opens Politicians, Asks, Mailings, Emails, Addresses to fix, Events, Conferences, Press and Scheduled jobs | Opens Press, Asks and Your account, and nothing else until an admin gives it pages |
| A page you haven't been given | Sends you to the staff home without saying why | Says you don't have that page, names the permission that opens it, and lists the admins, each with a link to email them |
| Pages anyone can open | Hide supporters' names, words and sign-ups from staff without `supporters` | Show everything to whoever has the page |
| Giving someone the waiting room | Means giving them every supporter page | Means ticking Waiting room |
| Losing a permission | Takes you off the notification categories it opened, but you go on watching what it opened | Stops you watching what it opened too |

The reason: staff who run the WhatsApp groups or Luma already see supporters' details there, so the site doesn't need to hide supporter data inside a page from someone who's been given that page.

## The permissions

| Permission | Pages, each with the pages under it | Notification categories it lets you take |
|---|---|---|
| `waiting-room` | Waiting room | waiting-room |
| `broadcasts` | Broadcasts | broadcasts |
| `supporters` | Supporters (a supporter's page, their letters, erasing them, downloading them), Blocked addresses, Sign-up upload | none |
| `campaigns` | Campaigns (a campaign, its letter, editing it), each letter's page | campaigns |
| `politicians` | Politicians, Mailings, Emails (and one-off threads), Addresses to fix | mailings |
| `events` | Events, Conferences (with their review) | events |
| `admin` | Scheduled jobs, Sent emails, Changes, Errors, Accounts, and every page above | technical |

`admin` brings every other permission with it, as it does today (`held()`). `campaigns` brings `politicians` with it, as Campaigns is the more private of the two, holding supporters' letters. On the accounts form, a permission brought with another shows ticked and can't be unticked.

A notification category is yours to take only if you can open the page of every kind in it, as today (`lib/accounts/deals-with.ts`). The campaigns category has "address blocked" in it, which waits on Addresses to fix, a Politicians page; `campaigns` bringing `politicians` is what lets whoever has Campaigns take it.

Watching follows the same rule. A watcher is copied on emails about what they watch and its notifications count as theirs, so someone watches only what they can open:

| Watching | Needs |
|---|---|
| a mailing to politicians | `politicians` |
| a broadcast | `broadcasts` |
| a campaign | `campaigns` |
| a conference | `events` |

Taking a permission away stops the watches it no longer allows, beside taking the person off its categories.

Press and Asks need no permission: they're open to everyone logged in, so the press category is open to everyone too. Press is our coverage and the press survey's finds; Asks is what politicians answered and who was asked, never which supporter wrote. Neither holds a supporter's details.

Your account and the staff home stay open to everyone logged in. A dashboard tile links to its page only if you can open it, as today.

## The table

`staff_accounts.permissions` stays a list of names, kept in alphabetical order. Only the names it may hold change.

| | Today | New |
|---|---|---|
| `staff_accounts_permissions_check` | `permissions <@ ARRAY['admin', 'supporters']` | `permissions <@ ARRAY['admin', 'broadcasts', 'campaigns', 'events', 'politicians', 'supporters', 'waiting-room']` |

`supporters` keeps its name but means less: the Supporters pages, not every page with supporter data.

The migration gives the accounts with `supporters` or `admin` what they open today. Accounts with neither get no permissions: on the day it ships they keep Press and Asks and lose the rest, as the pages they had stop hiding supporter data. An admin gives pages to those who need them.

| Account today | New |
|---|---|
| none | none |
| `supporters` | `broadcasts`, `campaigns`, `events`, `politicians`, `supporters`, `waiting-room` |
| `admin` (with or without `supporters`) | `admin` and all six others |

An account with no permissions today may deal with mailings or events, which it can't once it has neither. The migration takes it off them, as taking a permission away does (`keepDealsWithin()`). Every category must have someone dealing with it (`leavesNobody()`), so one left with nobody gets every admin. An account left with no permissions can open nothing that's watched, so it stops watching everything.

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

The column's default stays `'{}'`, so a first login gets no permissions.

## What goes from the pages

Each page checks one permission when it opens, and nothing inside it checks again. These pages stop hiding supporter data:

- a politician's page: who wrote each letter, and the links to the letters;
- Emails, and a one-off thread: supporters' names and words;
- Addresses to fix: the link to a letter held for an address;
- Events: each event's hosts;
- an event's page: its guests, and the button to email those going;
- a conference's page and review: its sign-ups, and approving places and beds;
- notes on a supporter (the Supporters pages only, so `supporters`).

A link to a page you haven't been given still shows, and leads to the "you don't have this page" page.

## Data protection

No new data and no new use, so the privacy policy and erasure don't change. `docs/data-protection.md` does:

- "security in proportion" and the risk of disclosure through a staff account name a permission for each page, given by an admin, in place of "the `supporters` permission on every page with supporter data";
- the storyboard's leak check becomes simpler and stronger: logged in with no permissions, every staff page but Press, Asks, the staff home and Your account is the "you don't have this page" page, and those four hold no supporter's name or email;
- the line about admins without `supporters` goes, as `admin` has brought `supporters` with it since `held()`.

## The work

- `PERMISSIONS`, its names and what each opens on the accounts form (placeholders for the words).
- Each page and action's `requireStaff()` names its page's permission, and `lib/staff-sections.ts` gives every page one.
- The checks of `supporters` inside pages go, with what they hid.
- The "you don't have this page" page in place of the redirect (`lib/accounts/auth.server.ts`).
- Watching checks the permission, and a change of permissions stops the watches it no longer allows, where it calls `keepDealsWithin()`.
- Who a notification is emailed to (`EMAIL_TO`, `lib/email/notify.server.ts`) reads the permissions an account holds, those brought with another included, from the one place that says which brings which.
- `docs/development.md` ("Staff accounts"), `docs/testing.md` (`permissions.spec.ts`) and `docs/data-protection.md` as above.

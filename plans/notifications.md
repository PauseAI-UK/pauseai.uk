# Notifications

Each feature tells staff that something needs them in its own way: an
email to the notification inbox, a strip on the dashboard, both, or a count
on a tab. This plan makes each one a notification: a row in the database,
shown the same way on every page, counted in the sidebar, and sent to the
people it's for.

Mocked up on the real staff pages:
https://claude.ai/artifact/J5XjAQieorWGSetsYjmtNA

## What staff will notice

|                                         | Today                                                                         | New                                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Hearing that something needs you        | An email to the shared notification inbox                                     | An email to you, for what's yours. The shared inbox goes                            |
| The sidebar                             | No counts                                                                     | A count beside each page with something waiting, yours in orange, others' in grey   |
| The dashboard                           | Strips for six kinds of thing                                                 | No strips                                                                           |
| A page with something waiting           | Nothing, but for the waiting room's To check count                            | A strip at its top, or a pill on each row where the page lists the things           |
| Who's told about a broadcast, mailing or campaign | A broadcast's creator, its template's submitter or its last scheduler, as each email has it; for a campaign or mailing, nobody | Everyone watching it. A Watch button on its page says how many, and lists them |
| Choosing what reaches you               | Nothing to choose                                                             | Your account: the categories you deal with, and what's emailed to you for each      |
| The waiting room                        | An email a day while anyone's held, and one for each question                 | One email when someone first waits, then one every 12 hours while anyone does       |
| A WhatsApp message that answers nothing | Emailed to the inbox and kept nowhere                                         | A chat in the waiting room, to reply to                                             |

## How it works

- **A feature opens a notification**, and the notification system shows,
  counts and sends it. No feature writes its own email or strip.
- **Everyone who can open its page sees it.** Broadcasts, Blocked addresses
  and the Waiting room need the supporters permission, Errors needs admin,
  and the rest are for all staff.
- **A to do** needs someone to act, and ends when that's done with its
  page's own buttons. **News** says something happened, and has a Dismiss
  button. Either ends when it's no longer true, and ends for everyone.
- **People watch broadcasts, mailings and campaigns.** You start watching
  one when you make it, send a text's words for approval, schedule or
  resume it, answer a reply to it, or publish a campaign's letter. The Watch
  button on its page then says Watching.
- **A notification is yours** if it's about something you watch, about your
  own Gmail, or in a category you deal with.
- **Each person ticks the categories they deal with**, which an admin can
  change too, and picks what's emailed to them for each: nothing, theirs or
  everything.
- **A _must reach_ kind emails whoever deals with its category**, whatever
  they picked. A category nobody deals with goes to the admins, so nothing
  reaches no one.
- **One message per notification**, sent once: what, detail, link. A job's
  run sends one at its end for everything it opened. A kind may remind
  while it's open, as the waiting room's does every 12 hours.
- **The backup Worker stays outside this.** It emails its own `ALERT_TO`, a
  person's address, as it must work when the site is what's broken.

## On the pages

- **Sidebar counts** sit beside the page each notification shows on, and
  count the things waiting: 2 replies count 2. Yours are orange, others' a
  grey "+2", or grey alone. On a phone, the bar shows how many are yours.
- **Every counted thing wears the count's pill**, orange or grey, so the
  number can be matched to the page. A strip's pill says whose it is ("2
  yours", "Watched by Sam", "Sam deals with press", "Anyone"), and a row's
  says "Waiting".
- **A strip** sits at the top of its page, yours first, and says how it
  clears. News is green, a to do amber, and a to do for something broken
  red.
- **No strip where the page lists the things itself**: Errors, Press,
  Addresses to fix, a broadcast's replies and the waiting room's To check.
  Their rows wear the pill.
- **A Watch button** sits in the top right corner of a broadcast's,
  mailing's or campaign's page, beside its other buttons, plain, with the
  number watching: "Watching 2" if you are, "Watch 1" if not. Pressing it
  lists who's watching, each with why ("made it", "scheduled it"), and
  your Watch or Stop watching. Mocked up as option B:
  https://claude.ai/artifact/Dxtcp72DNGNY8j54wyA7k5
- **Your account** asks "What you deal with", a tick for each category
  beside who else deals with it, then "What reaches you outside the site".
  **Accounts** has a "Deals with" column beside each person's permissions,
  and names any category nobody deals with.

## Every notification

Each bold row is a category. Red and must reach are in Sort. A blank "Ends
when" is news that only Dismiss ends, and _new_ marks a button or check
that doesn't exist yet. "Today" is every email and strip the notification
replaces.

| Notification                                              | Sort                   | Page              | Yours if you watch              | Ends when                                       | Today                                                          |
| --------------------------------------------------------- | ---------------------- | ----------------- | ------------------------------- | ----------------------------------------------- | -------------------------------------------------------------- |
| **Broadcasts**                                            |                        |                   |                                 |                                                 |                                                                |
| A template submitted for review                           | news                   | Broadcasts        | a broadcast using it            | WhatsApp decides                                | email, Cc submitter                                            |
| A template approved                                       | news                   | Broadcasts        | a broadcast using it            | its drafts are all scheduled or deleted         | email, Cc submitter                                            |
| A template rejected                                       | news                   | Broadcasts        | a broadcast using it            | it's sent again, or deleted                     | email, Cc submitter                                            |
| A template's quality dropped                              | news                   | Broadcasts        | a broadcast using it            | it recovers, or is paused, _new_                | among WhatsApp's alerts                                        |
| A template stopped or paused                              | news                   | Broadcasts        | a broadcast using it            | WhatsApp allows it again, or it's deleted       | email                                                          |
| Text replies waiting for an answer                        | to do                  | Broadcasts        | the broadcast                   | Reply or Nothing to do on each                  | email, Cc creator; strip                                       |
| A broadcast waits or is held back                         | news                   | Broadcasts        | the broadcast                   | it sends, gives up, or is stopped               | email, Cc scheduler                                            |
| A broadcast gives up                                      | news                   | Broadcasts        | the broadcast                   |                                                 | email, Cc scheduler                                            |
| WhatsApp: our number's quality or limit, or our account   | news, must reach       | Broadcasts        |                                 |                                                 | email                                                          |
| **Supporters**                                            |                        |                   |                                 |                                                 |                                                                |
| People to check in the waiting room                       | to do                  | Waiting room      |                                 | Let in, Dismiss, Reply or Nothing to do on each | emails: daily while held, each question, each stray message    |
| **Letters and MPs**                                       |                        |                   |                                 |                                                 |                                                                |
| A politician's address bounces or is blocked              | to do, red, must reach | Addresses to fix  | a mailing or campaign with letters held | changing the address, or Unblock                | email; strip; mailing's daily report                           |
| Replies waiting on a mailing                              | to do                  | Mailings          | the mailing                     | Reply or Nothing to do on each                  | strip                                                          |
| Mail in a shared mailbox matching no politician or thread | news                   | Correspondence    |                                 |                                                 | daily report                                                   |
| Letters-inbox mail a read couldn't handle                 | news                   | Correspondence    |                                 |                                                 | email; strip                                                   |
| Supporters' copies bounced, and replies held              | news                   | Blocked addresses | a campaign with letters there   |                                                 | daily report                                                   |
| A politicians import held for a decision                  | to do                  | Scheduled jobs    |                                 | apply or discard                                | email; strip                                                   |
| **Press**                                                 |                        |                   |                                 |                                                 |                                                                |
| Finds from a press survey waiting to be judged            | to do                  | Press             |                                 | Add to /press or Not ours on each               | report, one a survey                                           |
| **Events**                                                |                        |                   |                                 |                                                 |                                                                |
| An event that couldn't be tagged                          | to do                  | Events            |                                 | tagged on Luma, or the event passes, _new_      | email                                                          |
| **Technical**                                             |                        |                   |                                 |                                                 |                                                                |
| An error seen on the site                                 | to do, red, must reach | Errors            |                                 | Done                                            | email                                                          |
| A job's run failed                                        | to do, red, must reach | Scheduled jobs    |                                 | a later run works, or Run it now                | email; strip                                                   |
| A job's run reported new problems                         | to do                  | Scheduled jobs    |                                 | a later run reports none of them                | email                                                          |
| The letters or policy inbox disconnected                  | to do, red, must reach | Scheduled jobs    |                                 | someone logs in as it and connects it           | email; health check                                            |
| Someone's Gmail disconnected                              | to do, red             | Your account      | (yours if it's your Gmail)      | they connect it again                           | email, not to them                                             |

What the table can't say:

- **The waiting room** is one notification, counting everyone in To check:
  those held, and those let in whose newest message waits for staff. Its
  sidebar count is the To check tab's number. It replaces `emailHeld()`,
  which finds its last send by matching subjects in `email_sends`.
- **A stray WhatsApp message**, one that answers no broadcast and doesn't
  ask to join, becomes a chat in the waiting room: a `waiting_room` row in
  a new state, `stray`, with its own tab, and Reply and Nothing to do.
  While it waits for staff it's in To check, so it has no kind of its own.
  A stray number that later asks to join is welcomed as anyone is.
- **A politician's address** is one notification however many letters it
  holds, with the bounce's reason from `email_problems`.
- **The two Correspondence rows** show a strip with an Open in Gmail link
  for each message. The email names each sender and subject, read from
  Gmail as it's sent and kept nowhere.
- **The letters and policy inboxes** are staff accounts with a Gmail, and
  disconnect as anyone's does (`lib/email/gmail-access.server.ts`). Letters
  stop with them, so theirs is red and must reach. It shows on Scheduled
  jobs, which all staff can open, as reconnecting takes whoever can log in
  as the inbox, who may not be an admin.
- **Letters waiting too long** isn't a notification. It becomes the
  "letters-queue" health check, the oldest sendable letter being under 3
  hours old, in place of `tellOfLateLetters()`.

## The tables

Whatever a row is about that's in a table is a column with a foreign key.
`facts` holds only what has no table, such as a job's name, and what the
words need, such as counts. Each column, value and channel below is added
by the migration of the first kind that uses it, and joins the open-once
index then; the first PR's has `blocked_address` alone.

### `watchers`: one person watching one broadcast, mailing or campaign

A broadcast is a row in `mailings`. Stop watching deletes the row, and
acting again adds it back.

```sql
CREATE TABLE watchers (
  mailing_id bigint REFERENCES mailings ON DELETE CASCADE,
  campaign_slug text REFERENCES campaigns ON DELETE CASCADE,
  email text NOT NULL REFERENCES staff_accounts (email) ON DELETE CASCADE,
  why text NOT NULL CHECK (why IN ('created', 'submitted', 'scheduled', 'answered', 'published', 'pressed watch')),
  since timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(mailing_id, campaign_slug) = 1),
  UNIQUE NULLS NOT DISTINCT (mailing_id, campaign_slug, email)
);
```

| mailing_id | campaign_slug   | email                 | why       | since        |
| ---------- | --------------- | --------------------- | --------- | ------------ |
| 212        |                 | jane.smith@pauseai.uk | created   | 20 Nov 10:02 |
| 212        |                 | sam.jones@pauseai.uk  | scheduled | 24 Nov 08:55 |
|            | back-the-bill   | sam.jones@pauseai.uk  | published | 25 Nov 16:20 |

### `notifications`: one notification

At most one of the six columns is set. One kind about one thing is open
only once: opening it again updates it. A kind about nothing, such as the
waiting room's, is open once.

```sql
CREATE TABLE notifications (
  id bigserial PRIMARY KEY,
  kind text NOT NULL,                -- declared in code
  mailing_id bigint REFERENCES mailings ON DELETE CASCADE,
  template_id bigint REFERENCES whatsapp_templates ON DELETE CASCADE,
  blocked_address text REFERENCES email_blocks (address) ON DELETE CASCADE,
  luma_event_id text REFERENCES luma_events ON DELETE CASCADE,
  error_id bigint REFERENCES errors_seen ON DELETE CASCADE,
  gmail_account text REFERENCES staff_accounts (email) ON DELETE CASCADE,
  facts jsonb NOT NULL DEFAULT '{}', -- counts, codes, a job's name; never a person's name or address
  run_id bigint REFERENCES import_runs ON DELETE SET NULL, -- the run that opened it, so a run's go in one message
  opened_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  ended_how text CHECK (ended_how IN ('done', 'dismissed')),
  ended_by text REFERENCES staff_accounts (email) ON DELETE SET NULL, -- who dismissed it
  CHECK (num_nonnulls(mailing_id, template_id, blocked_address, luma_event_id, error_id, gmail_account) <= 1),
  CHECK ((ended_at IS NULL) = (ended_how IS NULL))
);
CREATE UNIQUE INDEX ON notifications
  (kind, mailing_id, template_id, blocked_address, luma_event_id, error_id, gmail_account, (facts ->> 'job'))
  NULLS NOT DISTINCT WHERE ended_at IS NULL;
```

| id  | kind                | mailing_id | template_id | blocked_address   | facts                    | run_id | ended_how |
| --- | ------------------- | ---------- | ----------- | ----------------- | ------------------------ | ------ | --------- |
| 41  | `texts-waiting`     | 212        |             |                   | `{"replies": 2}`         |        |           |
| 42  | `template-approved` |            | 88          |                   | `{"drafts": 2}`          |        | dismissed |
| 43  | `address-blocked`   |            |             | office@mp.example | `{"letters": 3}`         |        |           |
| 44  | `job-failed`        |            |             |                   | `{"job": "import-luma"}` | 9120   |           |
| 45  | `waiting-room`      |            |             |                   | `{"people": 3}`          |        |           |

- Deleting what a notification is about deletes the notification. That's
  how Unblock ends an address's.
- A held politicians import is keyed by its job, as a job holds one at a
  time, with `run_id` the held run.

### `notification_sends`: one notification sent to one place

So nothing goes twice, and a failed send, its `sent_at` empty, is tried
again. A reminder sends again once `sent_at` is old enough, and moves it
on.

```sql
CREATE TABLE notification_sends (
  notification_id bigint NOT NULL REFERENCES notifications ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('email', 'browser', 'discord')),
  recipient text NOT NULL,   -- a staff email, or for Discord a category
  sent_at timestamptz,
  PRIMARY KEY (notification_id, channel, recipient)
);
```

| notification_id | channel | recipient             | sent_at      |
| --------------- | ------- | --------------------- | ------------ |
| 41              | email   | jane.smith@pauseai.uk | 26 Nov 09:10 |
| 41              | email   | sam.jones@pauseai.uk  | 26 Nov 09:10 |

### `deals_with`: one person dealing with one category

Set by the person or an admin, and logged in the audit log, as a
permission is.

```sql
CREATE TABLE deals_with (
  email text NOT NULL REFERENCES staff_accounts (email) ON DELETE CASCADE,
  category text NOT NULL,   -- declared in code
  PRIMARY KEY (email, category)
);
```

| email                 | category |
| --------------------- | -------- |
| jane.smith@pauseai.uk | letters  |
| sam.jones@pauseai.uk  | press    |

### `notification_settings`: what reaches one person for one category

Set only by the person. No row means theirs by email, and nothing in the
browser.

```sql
CREATE TABLE notification_settings (
  email text NOT NULL REFERENCES staff_accounts (email) ON DELETE CASCADE,
  category text NOT NULL,
  by_email text NOT NULL CHECK (by_email IN ('nothing', 'yours', 'everything')),
  by_browser text NOT NULL CHECK (by_browser IN ('nothing', 'yours', 'everything')),
  PRIMARY KEY (email, category)
);
```

| email                 | category | by_email   | by_browser |
| --------------------- | -------- | ---------- | ---------- |
| jane.smith@pauseai.uk | letters  | everything | yours      |

### What isn't stored

- **The words**, made from `facts` by the feature's copy.
- **A kind's sort, page and category**, declared in code.
- **Whose a notification is**, worked out from its column: a mailing's
  watchers, the watchers of the broadcasts using a template
  (`mailings.template_id`), the watchers of each mailing or campaign with
  letters held for an address, a Gmail's own account, and whoever deals
  with its category.
- **The counts**, counted from the open notifications.
- **Each category's Discord webhook**, an environment variable.

## In code

- `watch({ mailing: id } or { campaign: slug }, email, why)` beside each
  action's `logChange()`, in `lib/email/watchers.server.ts`, as letters
  copies a campaign's watchers in; `<Watching>` on the page.
- `defineNotifications()` in each feature's copy, as `defineProblems()` is:
  each kind's category, sort, page, link, whether it must reach, how often
  it reminds, and `stillOpen()`.
- `notify(kind, about, facts, { run })` opens or updates one, and
  `ended(kind, about)` ends it, from the code that finishes it. `about` is
  the column and its value, `{ mailing: 212 }`.
- A sweep, in a scheduled function there already, ends what `stillOpen()`
  says is no longer true.
- `sendNotifications()` sends what's waiting, in place of `notifyStaff()`.

## Personal data

- **Staff:** the new tables hold staff addresses alone, and deleting a
  staff account deletes its rows. A check in `tests/checks/` holds that no
  kind's `facts` takes a name or address. Emails that went to the shared
  inbox go to staff's own.
- **Stray WhatsApp messages** are new to the database: a person's number
  and words, kept as the waiting room's chats are, and erased with their
  supporter as those are.
- **`docs/data-protection.md`** gets the stray messages in the waiting
  room's row, watchers, who deals with what and settings among staff's
  data, and loses the notification inbox. Discord and the browsers' push
  services join the processors if they're built. The privacy policy
  doesn't change.

## Phases

Each is a few PRs, with its flows in the storyboard, and each PR leaves
the site working. New words are placeholders until someone writes them.

Watching is done (`docs/domain-concepts.md`, "Watching"), and so are the
notifications, strips, Dismiss and sidebar counts, with these kinds: a
politician's address, replies on a mailing or broadcast, an import held,
a job's run failed or with new problems, letters-inbox mail not
understood, an event to tag, press finds, and a Gmail disconnected
(`docs/domain-concepts.md`, "Notifications").

2. **Every notification.** What's left, in two PRs:
   1. The rest that only email, ending `notifyStaff()`: the broadcasts'
      templates submitted, approved, rejected, dropping or stopped, a
      broadcast waiting, held back or giving up, and WhatsApp's account
      alerts; errors seen; and the two daily letters reports, of mail
      matching nothing and of supporters' copies bounced.
   2. What's new: stray messages in the waiting room, its reminder every
      12 hours, the template quality check, and the "letters-queue"
      health check.

   Every email also goes to the notification inbox, as nobody has said yet
   what they deal with. Each kind has a flow that pictures its email, with
   who it goes to, and its strip or count; each flow seeds its rows as the
   site would leave them, watchers and staff accounts too, and the fixture
   data has open notifications of each kind, so the served site shows
   them. _Done when_ `notifyStaff()` is gone, and every flow that shows a
   staff email shows it reaching the right people.
3. **What you deal with, and what reaches you.** `deals_with`,
   `notification_settings`, Your account and the Accounts column. Someone
   can deal with a category only if they can open the page of every kind
   in it, and losing a permission takes away the categories it gave, so
   nothing is emailed to someone who couldn't open its page; a category
   nobody with the permission deals with goes to the admins. _Done when_
   nothing emails the notification inbox and `NOTIFICATION_INBOX` is gone.
4. **One set of words per kind, if wanted.** Each kind's words become a
   title, one line of detail (what it is, or how it clears) and a link,
   the same wherever it shows: the strip's title, line and button; the
   email's subject, its first line and its link; and, once they're built,
   a browser notification's title, body and click, and a Discord post.
   What only an email can carry, as the page shows it anyway (an error's
   text, the list of messages or finds), is extra lines the email adds
   after them. Title and line are short enough for a browser
   notification, which cuts long ones, and plain text, with no Markdown,
   as Discord and browsers each show it differently. Today's emails,
   carried over as they are, are rewritten to this, a kind at a time, by
   a person.
5. **Later, each if still wanted.** Discord. Browser notifications, with a
   table of each browser someone allowed.

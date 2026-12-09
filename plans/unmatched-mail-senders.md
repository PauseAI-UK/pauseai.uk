# Listing policy@'s unmatched emails on their strip

## What staff notice

|                   | Today                                                                       | New                                                                                       |
| ----------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| The strip         | Says some emails matched no politician, with a button that opens policy@    | Lists each email, its sender and subject, with Open in Gmail; no button                   |
| The email         | Lists each email, its sender and subject, read from Gmail as it's sent      | The same, from what the site kept                                                         |
| A message deleted | Left out of the email, as Gmail can't find it                               | Still listed; Open in Gmail finds nothing                                                 |

It's the same as "Check MP emails not relayed" already does. The button
opens the whole of policy@, where the emails are mixed with everything
else, so the strip can't tell staff which they are.

## Why it needs a change to a table

The site keeps only each email's Gmail ID (`unmatched_mail`), so it
reports each one once. The sender and subject are read from Gmail when
the email to staff is sent. A strip is drawn on every staff page load,
and reading Gmail for every message on every load is too slow (up to a
hundred reads). The site has the sender and subject in hand when it
notes the email, so it keeps them then.

## The table

`unmatched_mail`, one row per email in policy@ (or the group's archive)
that matched no politician. It gets two columns:

- `sender`: the From address, as `senderOf()` reads it;
- `subject`: the Subject header.

For example:

| account           | gmail_message_id | sender                 | subject                    | found_at         | reported_at      |
| ----------------- | ---------------- | ---------------------- | -------------------------- | ---------------- | ---------------- |
| policy@pauseai.uk | 19a3f0c2d4e5b6a7 | jane.smith@example.com | Question about your report | 2026-12-08 09:12 | 2026-12-08 10:00 |
| policy@pauseai.uk | 19a3f1d9e8c7b6a5 | news@example.org       | This week in AI policy     | 2026-12-08 14:40 | 2026-12-08 15:00 |

Rows from before the change have neither. Their sender and subject are
read from Gmail once, by a one-off script, and kept the same way.

## Not kept

The body. Nothing else about the email: the strip and the email need
only who it's from and what it's called.

Once its notification ends, by Dismiss, the row's sender and subject are
set to null, and only the Gmail ID stays, as today, so that it's
reported once. So a stranger's address is kept only while staff have it
to deal with: there are 11 such emails since 10 November, all waiting in
the one notification open now.

## What changes in the code

- `keepIfPoliticianThread()` keeps the sender and subject with the ID.
- The notification lists its emails as `messages`, which its strip and
  email both show, in place of its button and of `emailLines`, so
  `emailLines` goes, as nothing else uses it. The cap of a hundred stays,
  with "And N more." after it on the strip too.
- Dismissing it nulls the sender and subject of the mail it held.

## Data protection

`docs/data-protection.md`'s row for this mail says it keeps only the
Gmail ID. It changes to say it keeps the sender and subject until staff
dismiss its notification. Erasing a supporter also nulls the sender and
subject of any row from their address, so one who writes to policy@ and
asks to be erased leaves only a Gmail ID here.

The privacy policy says we keep replies to our emails and what's
forwarded to us about letters, but nothing of other email sent to us.
These rows hold the sender and subject only until staff dismiss them,
so staff can find the email in Gmail, which holds the whole email anyway. Whether that needs a line in the policy
is for whoever writes it to decide.

The row for the jobs' runs (`import_runs`) says nothing in them is about a
person, but a read of Gmail keeps the sender and subject of each message
in the letters inbox it couldn't account for, for "Check MP emails not
relayed". That row should say so: they go with the run, within a month.

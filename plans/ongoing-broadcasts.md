# Ongoing broadcasts

A broadcast goes once today: at its time, to whoever its filter finds
then. An ongoing broadcast keeps going until a date staff pick. Anyone
the filter newly finds before then gets it too, once, a set time after
they're first found.

It's made from the filters there already are, so it works for any
audience. The first use is the PauseCon lobby on 2 March 2027, as below.

## What staff notice

|                          | Today                                                      | New                                                                                                          |
| ------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Who it goes to           | whoever the filter finds at its time                       | the same, and anyone it finds later, up to the date in "Keep adding people until"                             |
| When each copy goes      | all at once, spread over its finish time                   | "Wait 3 days after they're found": each copy goes that long after its reader is found                        |
| At the moment of sending | an event message checks its reader is still going          | every copy checks the filter still finds its reader, and is skipped as "no longer matches" if not            |
| The broadcast's page     | sent, or sending until its finish                          | "Adding people until 1 March", with the copies still to go and when each will                                |
| Cancelling               | stops the copies still to go                               | the same, and it stops adding people                                                                         |

An ongoing broadcast goes to each person once, however often they stop
and start matching. A second reminder is a second ongoing broadcast with a
longer wait.

## The lobby's reminders

Two ongoing broadcasts, each an event message to those going to the
Parliament Lobby. Both use the same filter, which exists today:

- Event: Parliament Lobby
- Campaign: Meet your constituents in Parliament on 2 March, Didn't write
- MP: Any MP

| Broadcast             | Wait    | Keep adding until |
| --------------------- | ------- | ----------------- |
| Write to your MP      | 2 days  | 23 February 2027  |
| Last call to your MP  | 10 days | 25 February 2027  |

Each has its reader's link to write to their MP, which opens the
campaign's letter filled in. Someone who writes in the meantime is no
longer found by "Didn't write", so their copy is skipped. People reach
the Event filter once the Luma import has run after they sign up.

## How long after

How the wait is measured is the one real choice.

- **O1. A wait on the broadcast** (recommended). "Wait N days after
  they're found" counts from the run that first found them. It works for
  any filter, whether someone found an event, a campaign or a list.
- O2. A filter, "Registered for the event more than N days ago", from
  when Luma has them registering (`luma_guests.registered_at`). It works
  only for events, and it needs the Event filter to carry a time.
- O3. A filter, "First seen more than N days ago". This is wrong for a
  supporter we've known for years who has just signed up.

## The tables

Two new columns on `mailings`. A copy waits in `broadcast_messages` with
the `not_before` it already has. A new reason to skip it:

```sql
ALTER TABLE mailings
  ADD COLUMN adding_until timestamptz,   -- ongoing until then; null for a broadcast that goes once
  ADD COLUMN wait_days integer CHECK (wait_days > 0); -- each copy goes this long after its reader is found

ALTER TABLE broadcast_messages DROP CONSTRAINT broadcast_messages_skip_reason_check,
  ADD CONSTRAINT broadcast_messages_skip_reason_check CHECK (skip_reason = ANY (ARRAY[
    'blocked', 'unsubscribed', 'no-permission', 'not-on-whatsapp', 'suppressed', 'bad-number', 'not-going',
    'no-longer-matches']));
```

| `mailings`   | Today        | After                                     |
| ------------ | ------------ | ----------------------------------------- |
| `state`      | sent, at its finish | sending until `adding_until`, then sent once its last copy has gone |
| `adding_until` | none       | `2027-02-23 23:59 Europe/London`          |
| `wait_days`  | none         | `2`                                       |

| `broadcast_messages` | Today                         | After                                                                  |
| -------------------- | ----------------------------- | ---------------------------------------------------------------------- |
| a row                | made for each reader when it starts | also made for each reader a later run finds, with `not_before` = found + `wait_days` |
| `skip_reason`        | `not-going` for an event message | `no-longer-matches` for any broadcast whose filter no longer finds them |

Nothing else is stored. Who is found is worked out by the filter on each
run, as today, and "once each" is a copy row already existing for that
supporter.

## Personal data

None that's new: it uses the filters, copies and links there are today.

## Open questions

Q1. When an ongoing broadcast starts, do those it finds then wait too, or
get it at once? A wait for all is simpler, and the same for everyone.

Q2. The sign-up page's button links to the lobby's campaign by a slug in
the code. Should staff pick an event's campaign on the event's page
instead, so the button, and a broadcast's link, works for any lobbying
day?

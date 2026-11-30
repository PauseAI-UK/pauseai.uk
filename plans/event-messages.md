# Messages to the people going to an event

This plan is a draft. The choices still to make are marked O, so they
can be answered by ID.

## In short

PauseCon and the lobbying days need to email the people going to an
event about that event, with things in each email that are theirs
alone, such as the link to write to their own MP. Today's broadcasts
can't do that well: every broadcast goes under a consent list, so it
misses whoever is going but never opted in to our updates. That's
nobody at a small event, but 7–29% of the guests of the bigger ones.

The messages these workflows send are of three kinds, and only one of
them is new:

1. **Automatic emails to one person**, such as "your accommodation is
   approved". The site sends these already, for other things.
2. **Emails staff write to everyone going to an event, about it**, such
   as the venue, the plan for the day, or "write to your MP". This is
   the new thing: event messages.
3. **Emails that promote something**, such as "you're coming on
   Saturday, come on Sunday too". These are marketing, and stay as
   broadcasts under a consent list, as now.

The recommendation is to build event messages as a new kind of
broadcast, sent to the people going to the events chosen, with no
consent list and no unsubscribe of their own, as Luma's own event
emails work.

## What the workflows send

From `plans/pausecon-2027.md` and `plans/parliament-lobbying.md` (#496),
and what any event needs:

| Message | To | Sent when | Kind |
| --- | --- | --- | --- |
| You're registered for a part, and reminders before it | each guest | they register; before it starts | Luma sends these |
| We've got your request for a bed, and will get back to you | the person asking | they send the form | 1 |
| Your bed is approved: tell us your nights | the person approved | staff approve | 1 |
| We can't offer you a bed | the person declined | staff decline | 1 |
| You haven't told us your nights yet | those approved without nights | staff choose to send | 2 |
| What to know about a part: the venue, times, what to bring | those going to it | staff choose to send | 2 |
| Write to your MP to ask to meet on the lobbying day, with their own link | those going to the lobby | staff choose to send | 2 (O1) |
| What your MP said, and what happens next, depending on the answer | those going to the lobby | staff choose to send | 2 |
| Your group and where to meet | those going to the lobby | the day before | 2 |
| The venue or time has changed, or it's cancelled | those going | when it happens | 2 |
| You're coming Saturday, come Sunday too | those going to any part | staff choose to send | 3 |

O1. Asking the lobby's guests to write to their MP. The lobbying day is
a meeting with their MP, so asking for that meeting is arguably a step
of the event they signed up for, and an event message. Asking about
anything else, such as a bill, would be campaigning, so marketing (kind
3). This is the organisation's call, and worth checking with whoever
advises it.

## What the rules say

- **Marketing (PECR).** The ICO counts a service message, one that's
  administrative and has no promotion in it, as outside the direct
  marketing rules. Adding promotion, even as a side note, makes it
  marketing. And it counts promoting a campaigning organisation's aims
  as marketing too. So an event message must stay about the event: no
  "and join our next action".
- **Gmail and Yahoo.** Gmail requires a one-click unsubscribe on
  marketing and subscribed messages from a sender of 5,000 a day, and
  says transactional messages are excluded. It also says recipients,
  not Google, decide what a message is, so an event message that reads
  as marketing will be reported as spam.
- **Our lawful basis.** `docs/data-protection.md` already gives running
  events as why we hold Luma registrations, on legitimate interests.
  Emailing someone about an event they registered for fits that.
- **WhatsApp.** Meta needs a person's opt-in before a business messages
  them, and a phone number given to Luma isn't one. So event messages
  are email only.

Sources: the ICO, [Identify direct
marketing](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/direct-marketing-guidance/identify-direct-marketing/)
and [Political
campaigning](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-for-the-use-of-personal-data-in-political-campaigning-1/political-campaigning-opinion-research-and-direct-marketing/);
Gmail, [Email sender guidelines
FAQ](https://support.google.com/mail/answer/14229414).

## Kind 1: automatic emails to one person

These are built with each feature that needs them, as the site's other
automatic emails are (a letter's confirmation, its relayed replies).
They need no consent and no unsubscribe, and nothing in this plan. The
accommodation emails belong to the accommodation feature in
`plans/pausecon-2027.md`.

## Kind 2: event messages

### The options

**A. Luma's blasts.** Staff write it on the event's page on Luma.
Nothing to build. Luma sends it to the statuses chosen (Going by
default), by email, text or push as each guest has set. But it can't
put anything of the guest's own in it, so no MP link, no "your group",
and nothing by their MP's answer. And it can be sent only until 7 days
after the event ends.

**B. Today's broadcasts, under a consent list.** Nothing to build. It
can put in each person's MP and link, and parts by condition. But it
reaches only those going who are also on the list: everyone at a small
event, but 71–93% at the big ones we counted.

**C. A new kind of broadcast: event messages.** Recommended. Everything
a broadcast does (fields, parts by condition, the writer, scheduling,
replies), sent to everyone going to the events chosen, whatever lists
they're on.

A and B stay as they are, so staff can still use Luma for a quick note
after an event.

### Who an event message reaches

- **In:** everyone going to any of the events chosen: approved, and
  still on Luma's guest list, as the Event filter counts them. One
  copy each, if they're going to several.
- **Narrowed by** the supporters list's other filters, as any broadcast
  is: "has a postcode", their MP's answer, and so on.
- **Out:** a blocked or bounced address, as for every email.

O2. Someone who opted out of everything. Luma's event emails still go
to them while they're registered: unsubscribing from a host doesn't
stop emails about an event you're going to. Should ours?

- **O2a. Send to them.** As Luma does. They chose to come.
- **O2b. Leave them out.** Safer, as "everything" sounds like
  everything, but they then miss that the venue changed.

Leaning O2a, with the footer saying how to stop (below).

### Unsubscribing

O3. What an event message's footer offers.

- **O3a. No unsubscribe, as Luma does.** The footer says why it came,
  and how to stop: "You're getting this because you're going to
  PauseCon: canvassing. Not coming? Say so on Luma, and these stop."
  Saying Not Going on Luma marks them declined, and the next email goes
  without them. A reply asking to stop reaches staff, as replies
  do now. Nothing new to store. Recommended.
- **O3b. A one-click unsubscribe from this event's emails.** Stops
  them for that event alone, leaving their RSVP. Needs a new kind of
  opt-out, kept per event, its page, and handling in replies.
- **O3c. The usual one-click unsubscribe**, which opts them out of
  everything. Simple, but a guest who just wants fewer emails loses our
  updates too.

### What's stored (C, with O3a)

A new table, `broadcast_events`. One row is one event whose people a
broadcast goes to.

| mailing_id | event_id |
| --- | --- |
| 41 | evt-pausecon-canvassing |
| 41 | evt-pausecon-talks |
| 41 | evt-pausecon-lobbying |

`mailings.audience` gains a third value, `events`, beside `politicians`
and `supporters`. Such a broadcast has no `topic`, as no list: what
it's about is its events. A check says it has at least one event before
it's scheduled.

Not stored:

- who it reaches, worked out when it sends from the guest lists, as a
  supporters broadcast's is from its filter;
- each guest's status, which is Luma's, as the import keeps it.

O3b would add an opt-out list `event`, with the event's ID on the row.

### What people see

- **An event's page:** its button reads "Email the 212 going", counting
  everyone an event message would reach, and opens a new one to that
  event.
- **The writer:** the To step has a third choice beside the email and
  text lists, the people going to events. Choosing it shows the events,
  with the event's page's already chosen, and a line under them: "Only
  about these events. Anything else is marketing, and goes under a
  list." The rest of the writer is as for any broadcast.
- **The email:** the footer from O3, in place of the lists' unsubscribe
  link.
- **The broadcasts list:** shows an event message's events where a
  broadcast shows its list.

### Size

A migration; who it reaches; the writer's To step; the footer; the
event page's button; the broadcasts list; tests and flows for each.
About the size of #514.

## Kind 3: promotion

No change. A broadcast under a consent list, as now. Its Event filter
can choose those going to Saturday, and its parts can speak to those
not yet going to Sunday.

## Personal data

- `docs/data-protection.md`: Luma registrations gain a use, emailing
  the people going about the event, on the basis they're already held
  on.
- The privacy policy: a line saying we email people going to an event
  about it, until they say they're not going.
- Erasure: nothing new with O3a. With O3b, the per-event opt-outs stay
  after erasure, as every opt-out does, to stop us emailing the
  address.

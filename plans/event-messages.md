# Messages to the people going to an event

## In short

PauseCon and the lobbying days need staff to write to everyone going to
an event, about that event, with things in each message that are the
person's own, such as the link to write to their MP.

Nothing does that today. Luma's blasts reach everyone going, but can't
put anything of the person's own in. Our broadcasts can, but each goes
under a consent list, so it misses whoever is going and never opted in
to our updates. That's nobody at a small event, and 7–29% of the guests
at the big ones we counted.

So broadcasts get one more list to send to, the people going to events.
A broadcast to it is an **event message**. It reaches everyone going,
whatever they've opted out of, and stops when they cancel on Luma. This
is how Luma's own event emails work.

## Which messages this is for

The messages PauseCon and the lobbying days send
(`plans/pausecon-2027.md` and `plans/parliament-lobbying.md`, #496) are
of four kinds. Only the third is new.

| Kind | Examples | How it's sent |
| --- | --- | --- |
| Luma's own | You're registered. It starts tomorrow. | Luma, as now |
| Automatic, to one person | We've got your request for a bed. Your bed is approved. | Built with the feature that needs it, such as accommodation |
| **Event message** | What to know about Saturday. Write to your MP to ask to meet on the lobbying day. What your MP said. Your group and where to meet. The venue has changed. You haven't told us your nights. | **This plan** |
| Promotion | You're coming Saturday, come Sunday too. | A broadcast under a consent list, as now, with its Event filter |

An event message is only about the event. That's what lets it go to
people who never opted in, or who opted out.

- The ICO puts a message that's administrative, with no promotion in
  it, outside the marketing rules. Any promotion in it, even a side
  note, makes it marketing, and so does promoting a campaign's aims.
- Asking the lobby's guests to write to their MP for a meeting on the
  day is a step of the event they signed up for, so it's an event
  message. Asking them to write about a bill would be campaigning, so
  promotion.
- `docs/data-protection.md` already gives running events as why we hold
  Luma registrations.

Sources: the ICO, [Identify direct
marketing](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/direct-marketing-guidance/identify-direct-marketing/)
and [Political
campaigning](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-for-the-use-of-personal-data-in-political-campaigning-1/political-campaigning-opinion-research-and-direct-marketing/);
Luma, [Unfollowing a
Host](https://help.luma.com/p/unsubscribing-from-a-host).

## Who gets one

- Everyone going to any of the broadcast's events. Going means approved
  and still on Luma's guest list, as the Event filter counts it.
- One copy each, however many of the events they're going to. PauseCon
  is an event a day, so a message about all of it names each day and
  goes once.
- By email, or by text to those whose registration has a phone number.
  A text needs a template WhatsApp has approved, as every text does.
- Fewer, if staff add the supporters list's other filters, such as
  their MP's answer.
- Not a blocked or bounced address, as for every email.
- **Opting out doesn't stop it.** Someone who has opted out of
  everything still gets event messages while they're going, so they
  hear that the venue changed.

## How someone stops them

They cancel on Luma. The import then has them as declined, and the next
message goes without them. Luma's blasts stop for them too.

The email looks like a Luma blast in this respect.

- **Its footer** says why it came and how to stop. As a draft, "You're
  getting this because you're going to PauseCon: Saturday. Not coming?
  Cancel there. To reach us, reply." Each event the person is going to
  is named and linked to its page on Luma.
- **Under that**, a broadcast's usual unsubscribe link, and its usual
  one-click header, so Gmail shows its Unsubscribe button. They do what
  they do now, and opt the person out of our lists. Event messages
  carry on.
- **A text's STOP** is the same. It opts them out of our text lists,
  and event texts carry on while they're going.
- **A reply** asking to stop reaches staff, as replies do now.

## What's stored

One new table, `broadcast_events`. A row is one event a broadcast goes
to the people going to.

| mailing_id | event_id |
| --- | --- |
| 41 | evt-pausecon-saturday |
| 41 | evt-pausecon-sunday |

Broadcast 41 goes to everyone going on either day.

`mailings.audience` says who a broadcast is to, and gains a third
value, `guests`, beside `politicians` and `supporters`. A broadcast to
guests has no `topic`, as it's under no consent list, and at least one
row in `broadcast_events` before it can be scheduled. It can be an
email or a text, and be spread over hours, as a supporters broadcast
can.

Not stored, and worked out each time:

- who it reaches, from Luma's guest lists when it sends, as a
  supporters broadcast's is from its filter;
- who has stopped, which is their status on Luma, as the import keeps
  it. There's no opt-out of event messages.

## What people see

**The writer's List.** After Email or text, the lists have one more,
Going to events. It's always there, on a blank new broadcast too.
Choosing it shows the events in the Event filter's picker.

```
Email or text   [ Email | Text ]

List   ( Updates ?)  ( Updates + Luma ?)  ( Volunteering ?)  (● Going to events ?)

       Events  [ PauseCon: Saturday ✕ ] [ PauseCon: Sunday ✕ ]  [ + Add event ▾ ]

       212 going. 9 have opted out of everything, and get this too.
       Only about these events. Anything else goes under another list.
```

The step before sending says the same count again.

**Where one starts.**

| From | Opens |
| --- | --- |
| An event's page, "Email the 212 going" | The writer, Going to events chosen, that event picked |
| Broadcasts, New broadcast | The writer, no list chosen |
| The supporters list with an Event filter, "Broadcast to these" | The writer under a consent list, as now, for promotion. Changing its list to Going to events picks the filter's events |

**Elsewhere.**

- The broadcasts list shows an event message's events where another
  broadcast shows its list.
- A supporter's page says when the two disagree, as a draft, "Opted out
  of everything, but still gets messages about PauseCon: Saturday while
  going."

## Personal data

- `docs/data-protection.md`: Luma registrations gain a use, writing to
  the people going about the event, on the basis they're already held
  on.
- The privacy policy: a line saying we write to people going to an
  event about it until they cancel.
- Erasure: nothing new.

## Size

A migration, who a broadcast reaches, the writer's List, the footer,
the event page's button, the broadcasts list and the supporter's page,
with tests and flows for each. About the size of #514.

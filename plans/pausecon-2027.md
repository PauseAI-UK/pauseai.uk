# PauseCon 2027: conferences, sign-up and accommodation

This plan is a draft. Open questions are marked Q and choices still to
make O, so they can be answered by ID.

## What PauseCon is

PauseCon is several days of events in London, about a month before the
march, from Saturday 27 February to Tuesday 2 March 2027. Each part is
its own Luma event, so that people browsing Luma find them:

- Saturday 27 February: training, then canvassing.
- Sunday 28 February: talks, workshops and meeting other members.
- Sunday 28 February, in the evening: a special guest panel, with
  limited places.
- Monday 1 March: talks and workshops, then a poster competition.
- Tuesday 2 March: the Parliament lobby, 11am to 5pm
  (`plans/parliament-lobbying.md`).

Around 300 people are expected at PauseCon, and the lobby is aiming
for 500 to 1,000. People need about two months' notice, so sign-ups
should open by the end of December. They close on Friday 12 February
2027. The march is on Saturday 10 April 2027.

## Features

Each feature is built and merged on its own, and each is useful beyond
PauseCon. They're listed in the order they can be built.

Done:

- Each event has a staff page, with its guests and a button to email
  them (#514).
- Broadcast fields for the reader's MP, and a link of their own to
  write to them on a campaign (#515).
- Event messages: a broadcast to everyone going to the events its
  Event filter names, whatever lists they're on, about those events
  (#517). The Event filter counts only those going (#526).
- Conditions in a broadcast's parts and filters on the lists are one
  thing (#536), so a new filter is a new condition too.

To build:

- A8. Conferences. The `conferences` and `conference_events` tables, a
  Conferences entry in the staff sidebar, and a page for each
  conference showing its events together, with a button that starts an
  event message to everyone going to any of them. No sign-ups yet. See
  "Conferences", below.
- A9. Shared sign-up pieces. `form_entry_luma` takes several events
  per form entry, and `addLumaGuest()` sends answers to an event's
  registration questions and an approval status as well as name and
  email. Any later form gets both. The lobby needs it for the postcode.
  See "Keeping the answers", below.
- A10. Sign-ups. The `conference_signups` table, with answers kept as
  question-and-answer pairs. Staff decide the sign-ups that need it,
  and edit any, on the conference's page, with each edit in the audit
  log. The supporters list gets a filter on a sign-up's state, which
  is a broadcast condition too (#536). The CSV download gains the
  nights.
  Needs A8. See "Decisions", below.
- A11. PauseCon's form 1, a bespoke page and route like the march's,
  as a plain mockup for our designer. Needs A9 and A10.
- A12. Form 2 and the hotel's confirmation: a personal link to form 2,
  and a personal link that records someone's yes to the hotel. Needs
  A10.
- A13. The emails the site sends itself when something happens: the
  sign-up received, the decision, and the accommodation confirmed.
  Needs A10.

## Conferences

A conference is a group of events, with accommodation. Conferences
get their own entry in the staff sidebar, and a page each. PauseCon
2027 is the first.

The tables, in the words the pages use:

- `conferences`: one row per conference, such as PauseCon 2027, with
  its name and dates.
- `conference_events`: one row per Luma event that's part of a
  conference, saying whether going to it needs approval (the panel
  does).
- `conference_signups`: one row per person who sends a conference's
  form, with the days they ticked and what they agreed to. A sign-up
  that asks for accommodation, or ticks an event that needs approval,
  waits for a decision (see "Decisions", below).

For example, PauseCon 2027 is one row of `conferences`, with five rows
of `conference_events`, one of them the panel, marked as needing
approval. Jane Smith ticks the Saturday and the panel, and asks for
accommodation, so she has one row of `conference_signups`, waiting for
a decision. Sam Jones ticks the Tuesday alone, so their row needs no
decision, and the site registers them on Luma at once.

What isn't stored: who's going to each event is Luma's, as the import
keeps it, so a conference's guests are worked out from its events'.

The Conferences page lists them. A conference's page shows its events
together, each linking to its own event page (#514), with how many are
going, and its sign-ups: those waiting for a decision, those approved,
with their nights, and those declined. It has a button to
start an event message (#517) to everyone going to any of its events,
with its events in the Event filter.

## The forms

Both forms are on our site. They're bespoke, as the march forms are
(`app/(march)/demonstrations/`): their own pages, fields and server
routes, calling the same shared pieces underneath. We build them as
very simple, plain mockups, and our designer then has an agent give
them their real design. The PauseCon domain redirects to the first.

### Form 1: signing up

The organisers' wording, as it stands. Every question is required
unless it says optional.

Intro: "Sign-ups close on Friday 12 February 2027." The form closes
itself then.

Section 1, events:

1. Which days would you like to come to? Tick boxes. "Tick all that
   apply. Start and finish times for each day are on the Luma event
   pages."
   - Saturday 27 February: training in the morning, canvassing in the
     afternoon
   - Sunday 28 February: talks, workshops and time to meet other
     PauseAI members
   - Sunday 28 February, evening: special guest panel, limited places
   - Monday 1 March: talks and workshops in the morning, poster
     competition in the afternoon
   - Tuesday 2 March: lobbying MPs in Parliament, 11am to 5pm
2. Will you need accommodation? Yes or no. "PauseAI can book
   accommodation for a limited number of people travelling in from
   outside London. If you say yes, we'll ask a few more questions, and
   if we can offer you a place we'll email you a second form for the
   details."

Section 2, about you:

3. Full name.
4. Email. "We'll register you on Luma with this email for each day
   you've ticked. If you don't have a Luma account yet, one will be
   created for you."
5. Mobile number. "So we can reach you on the day if plans change."
6. Postcode. "We use this to find your MP for the Parliament lobby and
   to match you with canvassing near you. If you don't live in the UK,
   put your country instead."
7. Do you have any access needs we should know about for the events?
   Optional, long text. "For example step-free access, seating, a
   hearing loop, or anything else that would help you take part."

Under these: "PauseCon will be photographed and filmed throughout, and
we cannot leave individuals out of photos. This material may be used on
PauseAI's website and in any other media." And: "Food may not be
provided at every session, so please bring your own lunch and snacks."

8. I have read and agree to follow the PauseAI code of conduct. A
   checkbox.

Section 3, getting to know you, shown only to those who tick the panel
or need accommodation. "The panel and accommodation have limited
places, so we'd like to know a bit more about you."

9. Are you 18 or over? Yes or no.
10. How have you been involved with PauseAI before, if at all?
11. Why are you concerned about the development of AI?
12. Why do you want to come to PauseCon?
13. I confirm I have signed up to the PauseAI march on Saturday 10
    April 2027. A checkbox.

After sending: "Thanks for signing up to PauseCon 2027! Once approved,
you'll get a Luma confirmation email for each day you ticked. If you
applied for the accommodation, we will send a second form soon with
further details."

Only the panel and accommodation need approval, so "Once approved"
needs rewording by the organisers: the other days are confirmed by
Luma straight away, and the panel once approved. The page can say
which applies to each person, from what they ticked.

When they send it, the site registers them on Luma for each day they
ticked that doesn't need approval, so Luma sends its own confirmation.
If they need accommodation or ticked the panel, their sign-up waits
for a decision.

An answer to question 6 that isn't a UK postcode is taken as their
country: it finds no MP, and the site treats them as from abroad.

### Form 2: accommodation details

Only for those offered a place, by a link in their email that's theirs
alone, so it knows who they are. This is the organisers' earlier
wording, not yet revised:

14. Any accessibility needs?
15. What nights do you want to stay? Friday, Saturday, Sunday, Monday,
    and Tuesday (limited places, only if you can't get back after
    4pm).
16. Anyone you would like to stay with?
17. Please confirm that you are definitely going to come, as PauseAI
    will be booking your accommodation. A button: "I won't disappoint
    all of you".

And an optional donation, suggesting £100.

### Keeping the answers

Whoever runs PauseCon will want to change what the forms ask, and how,
often and at short notice. So the site keeps as columns only what it
acts on, and the rest as pairs of a question, in the words it was
asked, and its answer. The columns are:

- in `form_entries`, as for every form: name, email, mobile number and
  postcode;
- on the sign-up: the days they ticked, whether they need
  accommodation, when they agreed to the code of conduct, its status
  if it needs a decision (waiting, approved or declined), who decided
  and when, the nights, when they confirmed they're coming, when they
  confirmed the hotel, and a note for staff.

Questions 7, 9 to 13, 14 and 16 are pairs. All the forms' wording is in one
copy file, so changing a question is a small PR, with no migration,
that an agent can make in minutes and the organiser can check on the
deploy preview. Old answers still read under the question they were
asked.

O19. Questions staff edit. If PRs turn out too slow, staff could add,
reword and remove the questions on the staff site, and the forms show
them as they stand. It's much more work: an editor for questions, and
forms that build themselves from them.

Two shared pieces change, and any later form gets both:

- `form_entry_luma` keeps one event per form entry, and a PauseCon
  entry registers someone for up to five, so it takes a row per entry
  and event.
- `addLumaGuest()` sends answers to an event's registration questions,
  such as the lobby's postcode, as well as name and email
  (`plans/parliament-lobbying.md`, "Signing up").

## Decisions

Staff decide each sign-up that waits for one, on the conference's
page. The main things they go on are whether the person has
volunteered with PauseAI before, and whether they know what PauseAI is
and what they're signing up for. People are expected to come to two or
three of the days to get a bed, but the form doesn't enforce it, as
there will be exceptions, such as a speaker.

O1. Approving people we already know. Someone with a record of
volunteering on the site (a past event, a letter to their MP, a march)
could be approved automatically, or shown to staff with that record
beside their sign-up. Showing it to staff is safer to begin with.

The site knows who has signed up for the march on its own form, so the
conference's page can show, beside question 13's tick, whether they
really have.

When a sign-up is approved, the site registers them on Luma for the
panel, if they ticked it, as already approved (Luma's add-guests call
takes an `approval_status`), and emails them. Its email links to form
2 if they need accommodation.

The panel's Luma event requires approval in Luma too, so someone who
RSVPs there directly waits for staff, who approve them on Luma. The
import already keeps each guest's Luma status, so the conference's page
can show those waiting on Luma beside the sign-ups.

Staff can edit a sign-up's columns on the conference's page, such as
someone's nights after they email to change them, or their
accommodation after a cancellation. Each edit goes in the audit log.

The hotel assigns the rooms. We give it lists of names for each night,
from the supporters list's CSV download, which exists already: staff
filter by the conference, "approved with accommodation" and a night.
The download gains columns for the nights. The site never reads a
sheet back, so nothing can fall out of step.

## The emails between them

1. Form 1 sent. Luma confirms each day that needs no decision. Those
   waiting for one get an email from us saying we've got their sign-up
   and will get back to them.
2. A decision. The approved get an email saying so, with the link to
   form 2 if they need accommodation, and Luma confirms the panel if
   they ticked it. The declined get an email saying so, which says
   they're still welcome on the days that need no approval.
3. Form 2 not yet sent. Reminders to the approved who haven't filled
   it in.
4. Form 2 sent. An email confirming that they've got accommodation,
   and their nights, with the donation link.
5. The hotel known. Once the hotel is booked, an email to everyone
   with accommodation: here is the hotel, please confirm you want to be
   here. The site records each confirmation.
6. Before PauseCon. Broadcasts to those going, such as the base's
   address, and to those not yet going to some day, about it.

Emails 1, 2 and 4 are sent by the site when they happen, with their
words in the copy file. Emails 3, 5 and 6 are broadcasts, which need
these filters on the supporters list, which are conditions for a
broadcast's parts too (#536):

- has signed up, and the sign-up is waiting, approved or declined;
- approved with accommodation but hasn't sent form 2;
- has accommodation but hasn't confirmed the hotel.

Email 5's confirmation is a link of the reader's own, like #515's link
to write to their MP, which records their yes on the sign-up.

Being registered on five Luma events means five sets of Luma's
reminders, which last time was a pain, though getting the events into
people's calendars worked well.

O21. Luma's reminders off for PauseCon's events, and our own instead:
one broadcast before each day to those going to that day's events.
Fewer emails, in our words, but they're ours to schedule.

O22. Luma's reminders left on, as they cost nothing and people are
used to them.

I recommend O21, if Luma lets reminders be turned off for each event.

Emails 3, 5 and 6 are event messages (#517), sent to everyone going to
PauseCon's events whatever lists they're on, with a filter on their
sign-up where it matters.

## Personal data

The forms collect the days someone is coming to, their access needs
for the events, whether they're 18 or over, their answers about
PauseAI and AI, whether they say they've signed up for the march, their
nights, who they'd like to stay with, their accessibility needs for
the accommodation, and staff's decision. Access and accessibility needs
are health data, which the law protects more closely, so they need
their own basis and the shortest keeping. Before anything is built,
this section will say what each does to `docs/data-protection.md`, to
the privacy policy and to erasure, and how long it's kept after
PauseCon.

The note on photographs is the organisers' to settle with whatever the
privacy policy says about filming at events.

## Open questions

Q26. The emails the site sends (1, 2 and 4). Is it right that the site
sends these itself the moment something happens, rather than staff
sending them as broadcasts?

Q27. Under 18. What happens to someone who says they're not 18 or
over: are they refused, or does staff decide?

Q28. The donation. Is it a link to the site's donate page, or a payment
in form 2 itself?

Q29. The confirmation button. Is pressing it what books their bed, and
what happens to someone approved who never presses it?

Q30. Access and accessibility needs. Who needs to see them (the venue,
the hotel?), and can they be deleted soon after PauseCon?

Q33. The march. Does someone who hasn't signed up for the march get
turned away, or is question 13 a nudge? If a nudge, the form could
link to the march's sign-up instead of asking them to confirm.

Q34. Form 2. Is its wording still the earlier draft, or is a new
version coming? It asks about accessibility needs again, which form 1
now asks for the events.

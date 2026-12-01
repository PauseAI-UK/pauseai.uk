# PauseCon 2027

PauseCon is five events in London from Saturday 27 February to Tuesday
2 March 2027, each its own Luma event:

- Saturday: training, then canvassing.
- Sunday: talks, workshops and meeting other members.
- Sunday evening: a special guest panel, with limited places.
- Monday: talks and workshops, then a poster competition.
- Tuesday: the Parliament lobby (`plans/parliament-lobbying.md`).

About 300 people are expected, and the lobby aims for 500 to 1,000.
Sign-ups open by the end of December and close on Friday 12 February.
The march is on Saturday 10 April 2027.

Only the panel and accommodation need approval. Accommodation is for a
limited number of people travelling from outside London.

## How it works for someone signing up

1. They fill in form 1 on our site: the days they're coming, whether
   they need accommodation, their details, and, if they ticked the
   panel or asked for accommodation, a few questions about themselves.
2. The site registers them on Luma for each day that needs no
   approval. Luma confirms those.
3. If something needs approval, the site emails them at once that we've
   got their request.
4. Staff approve or decline it on the conference's page. The site
   emails them the moment staff press the button, after a few seconds to
   undo. If approved for the panel, the site registers them on Luma as
   already approved.
5. If approved for accommodation, their email links to form 2, which
   asks their nights and a few more questions. Sending it gets them an
   email confirming their accommodation, with a link to donate.
6. Once the hotel is booked, an event message tells them which, with a
   link to confirm they'll be there.
7. Event messages (#517) before each day tell those going what they
   need, and remind the approved who haven't sent form 2.

The site's own emails (3, 4 and 5) are worded in the code for any
conference, with its name, dates, events and nights as fields. The
others are broadcasts staff write for each send.

## Still to build

Each is useful beyond PauseCon, and merges on its own.

- A8. Conferences. A conference is a group of Luma events, with
  accommodation. A Conferences entry in the staff sidebar, and a page
  for each, showing its events together with a button to start an event
  message to everyone going to any of them. Staff can watch one (#539).
- A9. Shared sign-up pieces. One form entry can register someone on
  several Luma events, and Luma gets the answers to an event's
  registration questions and an approval status, not just name and
  email.
- A10. Sign-ups. One row per person who sends a conference's form, with
  the days they ticked and, if something needs approval, its state.
  Staff decide and edit them on the conference's page, each edit in
  the audit log. Waiting sign-ups are a notification (#544). The
  supporters list gets filters on a sign-up's state, which are
  broadcast conditions too (#536), and its CSV download gains the
  nights, for the hotel's lists of names.
- A11. Form 1, a page like the march's sign-up, built as a plain mockup
  for our designer. It's a row in the table of forms and an entry in
  `lib/supporters/forms.ts` (#541).
- A12. Form 2, and the hotel's "I'll be there", each by a link that
  knows who the reader is, like #515's link to write to their MP.
- A13. The site's three emails.

A8, A9 and A10 can start now. A11 to A13 need A10.

## The tables

- `conferences`: one row per conference, such as PauseCon 2027, with
  its name and dates.
- `conference_events`: one row per Luma event in a conference, saying
  whether it needs approval (the panel does).
- `conference_signups`: one row per person who sends a conference's
  form.

For example, Jane Smith ticks the Saturday and the panel and asks for
accommodation: one sign-up, waiting for a decision. Sam Jones ticks the
Tuesday alone: one sign-up, needing none, and registered on Luma at
once.

A sign-up keeps as columns only what the site acts on: the days, whether
they need accommodation, when they agreed to the code of conduct, its
state, who decided and when, the nights, when they confirmed they're
coming and the hotel, and a note for staff. The rest of the answers are
kept as pairs of a question, in the words it was asked, and its answer.
The organisers will keep changing the questions, and this way a change
is a small PR to the forms' words, with no migration. Who's going to
each event isn't stored here: it's Luma's, as the import keeps it.

## The forms' questions

The organisers' own doc has the wording. In short:

Form 1: the days, as tick boxes; accommodation, yes or no; name,
email, mobile and postcode (or country, from abroad); the first line
of their address, only if they tick the lobby, for their letter to
their MP (`plans/parliament-lobbying.md`); access needs for
the events, optional; the code of conduct, to agree to; and a box to
hear from us, optional and unticked, worded as the march's. Only for
the panel or accommodation: 18 or over; how they've been involved with
PauseAI; why they're concerned about AI; why they want to come; and
that they've signed up for the march.

Form 2: accessibility needs; the nights, Friday to Tuesday; who they'd
like to stay with; a button to confirm they're coming; and an optional
donation, suggesting £100.

The message after form 1 says "Once approved, you'll get a Luma
confirmation email for each day you ticked". It needs rewording, as
only the panel needs approval.

## Choices

O1. Approving people we already know. Someone with a record of
volunteering on the site could be approved automatically, or shown to
staff with that record beside their sign-up. Showing it is safer to
begin with.

O21 or O22. Luma's reminders. Five events means five sets of them,
which was a pain last time. O21 turns them off and sends one event
message before each day; O22 leaves them on. I recommend O21, if Luma
lets them be turned off for each event.

## Personal data

The forms collect the days someone is coming, access and accessibility
needs, whether they're 18 or over, their answers about PauseAI and AI,
whether they say they've signed up for the march, their nights, who
they'd like to stay with, and staff's decision. Access needs are health
data, which the law protects more closely. Before anything is built,
this section will say what each does to `docs/data-protection.md`, to
the privacy policy and to erasure, and how long it's kept after
PauseCon.

## Open questions

Q27. Under 18. Is someone who says they're not 18 or over refused, or
does staff decide?

Q28. The donation. A link to the site's donate page, or a payment in
form 2 itself?

Q29. The confirmation button on form 2. Is pressing it what books
their bed, and what happens to someone approved who never presses it?

Q30. Access needs. Who needs to see them (the venue, the hotel?), and
can they be deleted soon after PauseCon?

Q33. The march. Is someone who hasn't signed up for the march turned
away, or is the question a nudge? If a nudge, the form could link to
the march's sign-up instead.

Q34. Form 2. Is a new version of its wording coming? It asks about
accessibility needs again, which form 1 now asks.

Q38. Texts. Is the mobile number, asked "so we can reach you on the
day", a yes to texts about events whatever the box says, as April's
march takes its number?

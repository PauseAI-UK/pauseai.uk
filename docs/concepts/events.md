# Events and conferences

Our events, which come from Luma, who on staff owns each, and the
conferences made of several of them. The march sign-up is in
`docs/briefings-and-marches.md`.

## Events and their owners

Our events are Luma's, as the import copies them (`luma_events`). The
staff events page (`/staff/outreach/events`) lists our own
(`lib/events/list.ts`). An event is still to come until midnight in the
organisation's time zone on its day, however late it began
(`stillToCome()`).

An organiser can have Luma show where an event is only to those
registered, often as it's someone's home (`location_visibility`). Luma's
API still gives us the address, which staff see, with a mark beside the
event's name. The public site reads Luma's API itself, and leaves the
venue out.

A host's supporter page lists the events they hosted. Luma doesn't say when
someone became a host, so each is dated when the import first found them
hosting it. A host already there on the event's first read is dated when the
event was made on Luma.

An event's own page (`/staff/outreach/events/<id>`,
`lib/events/event-page.server.ts`) lists the guests Luma lists. Each guest is
a row, linked to their supporter where the site has made one, and never merged
with another guest of the same supporter's: the rule every list of people at
our events keeps ("Conferences", below). The page's button starts an event
message to those going to it (`lib/broadcasts/event-audience.server.ts`;
`docs/concepts/broadcasts.md`, "Broadcasts to supporters").

**Owners.** Each event can have one owner on staff (`event_owners`,
`lib/events/staff-events.server.ts`), kept apart from `luma_events` as
only the import writes that. Any staff member can make anyone with a staff
account an event's owner, but can't take an owner away. An event still to
come with no owner gets one at the end of each import, by the
organisation's rules (`owners` in its entry in `lib/organisations.ts`,
read by `lib/events/owners.ts`). Someone the rules name who has no staff
account gets nothing: the event stays with no owner, and its page shows
that as an error until someone takes it.

### The questions an event asks

An event on Luma can ask those who register questions of its own. The
import keeps each event's questions as Luma labels them
(`luma_events.questions`), and an event's page lists them.

Of the answers, the site keeps two, finding each question by its label,
in any case (`questionKept()` in
`lib/server/outside-services/luma-guests.server.ts`):

- a postal code, from a question whose label says the organisation's
  country's word for one: "postcode" in the UK, "ZIP" or "postal code" in
  the US (`question` in `lib/postal-codes.ts`). The answer is kept as the
  country keeps a code, so "94103-1234" is kept as 94103, and one that
  can't be a code isn't kept;
- the first line of an address, from one whose label contains "First line
  of your address".

The event's page says so beside each of those questions. A question with
nothing beside it is one whose answers stay on Luma, so one worded another
way, such as "Address line 1", shows as not kept. The same labels say
which questions the site answers when one of our forms registers someone
for an event (`addLumaGuest()`, in the same file).

**A lobbying day's event asks both.** On a lobbying day supporters meet their
own MPs, and are asked beforehand to write to them. The postcode finds each
guest's MP. An MP's office wants a constituent's address before it takes their
letter seriously, so the link to write to their MP fills in the first line the
guest gave (`docs/concepts/broadcasts.md`, "Fields and parts"), and without it
each of them is stopped to type it. So whoever sets up a lobbying day's event
on Luma adds two questions, one with "postcode" in its label and one with
"First line of your address", then checks the event's page here says both are
kept.

## Conferences

A conference is a named group of our Luma events that people sign up for
together, such as the days of a PauseCon (`conferences`, and
`conference_events`, a row for each event that belongs to one;
`lib/conferences/`). Luma has nothing that joins the events, so staff
make the conference on the staff site (`/staff/outreach/conferences`),
giving its name, its slug, which is in its pages' addresses and never
changes afterwards, its events, and the nights it offers beds for.

Nothing about an event is kept with the conference. Its pages read each
event, and how many of its guests are going and how many wait for a host's
approval, from what the Luma import has, as the events list does.

**Signing up.** People sign up for a conference on a public form written for
it, as each march has its own, since each conference asks different questions.
PauseCon UK 2027's is at `/pausecon-uk-2027/sign-up`
(`app/(sites)/pauseai-uk/(march)/pausecon-uk-2027/`; its checks are
`lib/conferences/pausecon-uk-2027.ts`). What each conference's code has is its
entry in `CONFERENCE_CODE` (`lib/conferences/conference-code.ts`), by its
slug: its form, the day each of its form's days is on and between which times,
by its clock, whether it has a nights form, and when its form stops offering
beds. A conference with no entry has no public page. The form matches each day
to the conference's event that starts then. So it opens only once staff have
made the conference with one event for each day, and it leaves out an event
that matches no day, such as a social. What every conference's form does once
its check has passed is the same, `conferenceTaking()`
(`lib/conferences/signups.server.ts`). It refuses someone whose email has
signed up for the conference already, registers them on Luma for each event
they chose, and keeps the sign-up, whatever Luma said.

A row of `conference_signups` is one person's sign-up to one conference.
Who they are is its form entry. It adds only what nothing else holds:

- `bed`: empty if they asked for none, else where the request stands, with
  who decided and when;
- `nights`, the nights they chose once the bed was approved, and
  `nights_link_hash`, the hash of the token in their link to choose them
  (below). Nothing reads or writes `hotel_confirmed_at`;
- `answers`, every answer the site only shows, each with its question as
  the person saw it, the form it was on and when it was sent. So a
  question reworded needs no migration, and an old answer stays beside the
  question that was asked;
- `note`, which staff write.

The days they're coming aren't in the row. Where a sign-up stands for each
event is as Luma has its guests (`luma_guests`), or, until the import has
copied a new registration, what the form asked of Luma and whether Luma
took them.

**One row is one registration.** Every list of people at our events keeps
this rule, as an event's page has a row for each of Luma's guests
(`lib/conferences/registrations.server.ts`). A row is a sign-up, with the
Luma guests under the address it gave, or a Luma user who registered for
the conference's events without the form. It's linked to its supporter
where the site has made one, and never merged with another of the same
supporter's. So someone who signed up twice, or registered under two
addresses, has two rows, each with its own address, bed and answers, and
nothing has to choose which is theirs. The counts of sign-ups, of places
waiting and of beds waiting count the same rows, so they agree with the
list and the review.

**Places and beds.** Staff decide both on the conference's review
(`/staff/outreach/conferences/<id>/review`), one registration at a time.
A place is Luma's: the site tells Luma, which emails the guest. A bed is
the site's own (`lib/conferences/beds.server.ts`): it keeps the decision
and emails the person. An approval's email has their own link to the
conference's nights form, `/<slug>/nights/<token>`, which the conference's
own code serves, as its entry in `CONFERENCE_CODE`
(`lib/conferences/conference-code.ts`) says. A
conference with none can't approve a bed, as the email's link would lead
nowhere.

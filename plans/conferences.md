# Conferences

## The problem

PauseCon London 2027 is five events over four days. People sign up for
several of them at once. One event, the panel, has limited places, so
staff approve who comes. We also book hotel beds for some people
travelling to London, and staff approve those too.

The site can't do any of this today. It treats every Luma event
separately, its sign-up forms register people for one event only, and
it has no way for staff to approve a person for anything.

The last PauseCon was run with Luma, Zapier, Airtable and a Fillout
form, plus a spreadsheet for the hotel that staff kept by hand. Each
tool had its own copy of who was coming, and the copies often
disagreed.

## What a conference is

This plan adds conferences to the site. A conference is a named group
of Luma events that people sign up for together. It can offer
accommodation, which staff approve.

The staff pages, the database tables and the automatic emails are
general, so a later conference uses them without new code.

The public sign-up form is not general. Each conference has a form
written for it, as each march has, because each conference asks
different questions. The form calls shared code to record the sign-up
and register the person on Luma.

Luma still lists the events, sends each person a confirmation and a
calendar invitation, and holds the approval of places at an event.

## PauseCon London 2027, the first conference

The plan uses PauseCon London 2027 as its example, and calls it
PauseCon for short. Its five Luma events are:

- Saturday 27 February, 10am to 5pm: training, then canvassing.
- Sunday 28 February, 10am to 5pm: talks, workshops and meeting other
  members.
- Sunday 28 February, 6:30pm to 8:30pm: a special guest panel. Places
  are limited, and its Luma event requires approval.
- Monday 1 March, 9:30am to 5pm: talks and workshops, then a poster
  competition.
- Tuesday 2 March, 11am to 5pm: lobbying MPs in Parliament
  (`plans/parliament-lobbying.md`).

The five events exist on Luma, and are private while we test. Their
links stay out of this plan until they're public.

The lobby aims for 1,000 people, the panel seats up to 500, and we pay
for beds for up to 150 people travelling from outside London. The
panel and the beds are for people who are 18 or over and have signed up
for the march on 10 April 2027.

Sign-ups open by the end of December. They close on Friday 12 February
2027, when a developer takes the form down. The site doesn't close it
automatically.

## What happens when someone signs up

1. The person fills in PauseCon's form. They tick the days they're
   coming, say whether they need a bed, and give their details. If
   they ticked the panel or asked for a bed, the form also asks a few
   questions about them.
2. The site registers them on Luma for every event they ticked. Luma
   confirms each event straight away, except the panel. Because the
   panel requires approval, Luma holds their place there as pending.
   The page they see next lists each day they ticked and says whether
   they're registered for it.
3. If they asked for a bed or ticked the panel, the site emails them
   to say we have their request and will reply.
4. Staff open the conference's page and decide. The bed and the panel
   place have separate Approve and Decline buttons, and staff press
   each one they mean.
   - When staff decide a panel place, the site tells Luma, and Luma
     emails the person.
   - When staff decide a bed, the site emails the person.
5. A person whose bed is approved gets a link in that email to a second
   form, which asks which nights they'll stay. When they send it, the
   site emails them a confirmation.
6. Staff write the remaining emails themselves, as event messages
   (#517). These remind people to send their nights, give the hotel's
   address, and say what to bring each day.

Occasionally Luma won't register someone for a day. Their sign-up is
kept all the same. The page after sending says which day didn't
register, and links to that day's page on Luma, so they can register
there themselves. Staff aren't notified. On the two marches, Luma
didn't take 13 of 350 sign-ups, and 11 of those people registered on
Luma themselves from the same kind of link.

A person can sign up only once for a conference. If they send the form
again with the same email address, the page says they've already
signed up and asks them to email us about any change. Staff can change
a sign-up on the conference's page.

Some people will find the panel on Luma and register there, without
our form. Luma holds their place as pending too. The conference's page
lists them with everyone else who is waiting, and staff approve them
with the same button.

## What staff see

The staff sidebar gets a Conferences entry. It shows a count of the
people waiting for a decision.

The Conferences page lists the conferences and has a New conference
button. The form for a new conference asks for its name, its slug, the
nights it offers beds for, and its Luma events. The slug appears in web
addresses. The form suggests one from the name, staff can change it
there, and it can't be changed afterwards. Staff can edit the name,
nights and events later.

A conference's own page shows:

- its events, each with a link to its event page (#514), the number of
  people going, and the number whose place is pending;
- the people waiting for a decision, each with their answers and the
  Approve and Decline buttons. Beside each person's name is a short
  summary of their history with us, such as "4 events, 2 letters",
  which links to their supporter page for the detail. The supporters
  list already counts each person's events, so the summary uses the
  same counts. Staff decide every request by hand. The site approves
  nobody automatically;
- everyone who has signed up, with their days, bed and nights. Someone
  whose bed is approved but who hasn't sent their nights says so in
  their row;
- a button that starts an event message to everyone going to any of
  its events;
- a Watch button (#539).

A conference has one notification (#544). It opens when the first
person is waiting for a decision, says how many are waiting, and
closes when nobody is. It goes to the staff watching the conference.
Whoever makes a conference starts watching it, and so does anyone who
approves or declines a request.

Only staff with the supporters permission see the people, as on an
event's page.

A supporter's page shows their sign-up: the conference, their bed and
their nights.

For the hotel, staff filter the supporters list to the people with an
approved bed on a given night, and download it as a spreadsheet. The
hotel assigns the rooms. We book a bed only for someone who has sent
their nights, so a person who was approved but never sends the second
form is on no night's list and gets no bed.

## The emails

The site sends four emails automatically. Their wording is in the code
and is the same for every conference. The conference's name, the
event's name and the person's nights are filled in for each email.

| Email                  | Sent when                                              |
| ---------------------- | ------------------------------------------------------ |
| Request received       | Someone signs up and asks for a bed or ticks the panel |
| Bed approved           | Staff approve a bed. It links to the second form       |
| Bed declined           | Staff decline a bed                                    |
| Accommodation confirmed | Someone sends the second form                          |

Luma sends a confirmation for each event, with a calendar invitation,
and a message when staff approve a pending place. We keep those.

Luma also sends each guest a reminder a day before an event and
another an hour before, by email, text and its app. Someone coming to
all five events would get ten. We turn these off for each of
PauseCon's events, and staff send one event message before each day.
A host turns them off on the event's Luma page, under Blasts, System
Messages, Event Reminders, with "Send Automatic Reminders"
(https://help.luma.com/p/update-to-reminders-on-luma). We've found
the setting on our own events. It's a setting on Luma's website for
each event. Luma's help pages mention no way to
set it through the API, so whoever sets up a conference's events does
it by hand.

Staff write everything else as event messages, because each one goes
to a group at a time staff choose, with wording written for that
occasion. The main ones are:

- a reminder to people with an approved bed who haven't sent their
  nights;
- the hotel's name and address, with a link each person presses to
  confirm they'll be there;
- practical details before each day.

These need three new filters on the supporters list. A filter is also
available as a condition inside a broadcast (#536).

- The person's bed is waiting, approved or declined.
- The person's bed is approved, and they haven't sent their nights.
- The person has sent their nights, and hasn't confirmed the hotel.

## The tables

Two tables are there already: `conferences`, a row for each conference,
with its slug, name and nights, and `conference_events`, a row for each
Luma event that belongs to one (`docs/domain-concepts.md`,
"Conferences"). The plan adds one more.

### `conference_signups`

One row is one person's sign-up to one conference.

```sql
CREATE TABLE conference_signups (
  id bigserial PRIMARY KEY,
  conference_id bigint NOT NULL REFERENCES conferences ON DELETE CASCADE,
  -- The form entry made when they sent the sign-up form.
  entry_id bigint NOT NULL UNIQUE REFERENCES form_entries ON DELETE CASCADE,
  -- Their answers to both forms' questions. See below.
  answers jsonb NOT NULL DEFAULT '[]',
  -- Empty if they didn't ask for a bed.
  bed text CHECK (bed IN ('waiting', 'approved', 'declined')),
  -- A staff address, kept as text, as conferences.created_by is, so removing the account leaves the decision.
  bed_decided_by text,
  bed_decided_at timestamptz,
  -- The nights they chose on the second form. Empty until they send it.
  nights date[],
  -- When they pressed the link in the hotel email to confirm they'll be there.
  hotel_confirmed_at timestamptz,
  -- A note staff write.
  note text
);
```

| id  | entry_id | bed      | bed_decided_by       | nights        | hotel_confirmed_at |
| --- | -------- | -------- | -------------------- | ------------- | ------------------ |
| 7   | 9021     | approved | sam.jones@pauseai.uk | 26 and 27 Feb | 20 Feb             |
| 8   | 9022     |          |                      |               |                    |
| 9   | 9023     | waiting  |                      |               |                    |

- Row 7 is Jane Smith. Jane ticked Saturday and the panel, and asked
  for a bed. Staff approved the bed, and Jane chose two nights and
  confirmed the hotel.
- Row 8 is Ali Khan. Ali ticked Tuesday only and asked for no bed, so
  staff had nothing to decide.
- Row 9 is Tom Brown. Tom asked for a bed, and staff haven't decided
  yet.

**The person's details.** The row doesn't repeat the person's name,
email, phone, postcode or address. Those are in their form entry, as
for every form, and the form entry links to their supporter record.
Erasing a person deletes their form entries, which deletes their
sign-ups.

**The bed decision.** The site stores it in `bed`, because nothing
else holds it.

**The panel decision.** The site doesn't store it. Luma holds each
person's status for each event, and the Luma import already copies it
into `luma_guests.approval_status`. When staff press Approve or
Decline for a place, the site calls Luma's Update Guest Status, and
the next import brings the new status back. Storing it here as well
would give two copies that could disagree.

**The days they're coming.** These aren't in the row either. Two
existing tables hold them, and they say different things.

- `form_entry_luma` records what the form asked Luma to do when the
  person signed up, and whether Luma took them, a row for each event.
  It is written once and never changes.
- `luma_guests` is Luma's own guest list, which the Luma import
  refreshes every five minutes. It changes when someone cancels on
  Luma or staff approve their place.

The conference's page shows who is going from `luma_guests`, because
that is what's true now. It uses `form_entry_luma` only for the few
minutes before the import has caught up with a new sign-up.

**The answers.** A column exists only for something the site acts on.
The bed decision drives the buttons, emails and filters. The nights
make the hotel's list. The hotel confirmation shows who still needs
reminding. Every other answer goes in `answers`, including agreeing to
the code of conduct, because the site only displays them.

Each answer is stored with the question exactly as the person saw it,
the form it came from, and when that form was sent:

```json
[
  { "form": "signup", "at": "2027-01-04T19:02Z", "question": "Are you 18 or over?", "answer": "Yes" },
  { "form": "signup", "at": "2027-01-04T19:02Z", "question": "Why do you want to come to PauseCon?", "answer": "…" },
  { "form": "accommodation", "at": "2027-01-15T08:40Z", "question": "Anyone you would like to stay with?", "answer": "…" }
]
```

The organisers expect to change the questions often. Stored this way,
a changed question needs an edit to the form's wording and no database
migration, and an old answer still shows beside the question the
person was actually asked.

**Changes by staff.** Each decision, and each change staff make to a
sign-up, is recorded in the audit log.

**Other tables.** `notifications` gains a `conference_id` column, as
`watchers` has, so staff who watch a conference are notified about it.

## Phases

Each phase is one pull request, and each needs the one before it, so
they're built one after another. Phase 1 is done: staff can set up
PauseCon London 2027, see its five events on one page, watch it, and
write to everyone going. Phase 2 must be live when sign-ups open at the end of
December. Phase 3 should follow within two weeks, and phase 4 by
mid-January, before we book beds. Until phase 4, nobody's bed can be
approved.

The Luma import already brings in private events and whether each
requires approval. The shared code for registering on Luma from a form
already registers one form entry for several events, sends the answers
to the questions on postcode and address, adds a guest as pending to an
event that requires approval, and tries again when Luma is over its
limit.

Luma blocks for a whole minute once it's over its limit of 200
requests, so a retry helps only near the end of a block. The page
after sending, with its link to each day that didn't register, is what
covers the rest.

### Phase 2: signing up

Ask for the latest page copy and sign-up form questions before
starting ("PauseCon's page and forms", below).

- The `conference_signups` table.
- Shared code that records a sign-up and registers the person on Luma
  for each event they ticked, using the changes above.
- The page after sending, with a line for each day.
- The "request received" email, to anyone who asks for a bed or ticks
  an event that requires approval.
- PauseCon's public page at `/pausecon-london-2027`, with the
  organisers' page copy. Its buttons lead to the sign-up form, which
  has a page of its own at `/pausecon-london-2027/sign-up`. After
  sending, the lines for each day take the form's place on that page,
  and so does the message to someone who has already signed up. The
  form is too long to sit on the page itself: it would be about a third
  of it.
- The form is a new row in the table of forms (#541), which says what
  its box and its mobile number mean for consent.
- Both pages have the look of the march's page ("The page's look",
  below).
- The conference's page lists the sign-ups, and a supporter's page
  shows theirs.
- On the Conferences list, how many are going to a conference moves
  into the grey line under its name, so the counts for each event sit
  level with the name.
- A supporter's place has a fixed tie-break. It comes from their newest
  event registration, and the `supporter_place` view doesn't say which
  wins when two share a time, so the place can differ from one read to
  the next. Signing up for several days at once makes that common. The
  fix has a test that fails without it.

After this phase, the public can sign up, and anyone who asked for
something that needs approval has an email saying we'll reply. Staff
can see who has signed up, but can't yet decide anything on the site.

### Phase 3: panel places

- The list of people waiting, on the conference's page, with their
  answers, and the summary of their history that links to their
  supporter page. It includes people who registered
  for the panel on Luma without our form.
- Approve and Decline for a pending place, which the site sends to
  Luma.
- The notification for people waiting, and the count in the sidebar.

People who asked for a bed appear in the list as waiting, with no
buttons for the bed yet.

After this phase, staff approve panel places on the conference's page.

### Phase 4: beds

Everything about a bed is in this one phase, so that approving a bed
always leads somewhere. The "bed approved" email links to the second
form, so the two can't be built apart.

Ask for the latest second form's questions before starting
("PauseCon's page and forms", below).

- Approve and Decline for a bed, which the site stores.
- The "bed approved" and "bed declined" emails.
- The second form. Each person reaches it by a link that identifies
  them, like the link to write to their MP (#515). Where it asks for
  their nights, it highlights that Tuesday night is really only for
  people who can't get home after 5pm, and that its places are very
  limited.
- The "accommodation confirmed" email.
- A field staff can put in an event message that gives each reader a
  link to confirm the hotel.
- The three filters on a bed.
- A column for each night in the supporters list's download.
- Staff changing a sign-up's nights and note.

After this phase, staff decide beds, and can send the hotel a list of
names for each night.

## The storyboard

A sign-up passes between the person, the site, Luma and staff, over
several weeks. Nobody can check that by reading the code, so the
storyboard's flows are how the organisers and reviewers see that it
works. They must be written with more care than usual.

- **Every step has a frame.** That means each page the person sees,
  each email they get, each thing staff see, and the result of each
  button staff press. A step with no frame is a step nobody has
  checked.
- **Every email the site sends is pictured**, in the flow that sends
  it, straight after it's sent.
- **The story reads without the code.** Each `story()` line says who
  is doing what and why, in the words the pages use. Someone who has
  never seen the plan should be able to follow a sign-up from the form
  to the hotel by reading the flows in order.
- **What Luma does is said in the story.** The flows run on a fake
  Luma, so a frame can't show Luma's own emails. The story says when
  Luma would confirm an event or tell someone their place is approved.
- **Each flow is one thing a person does**, about ten frames at most,
  as for every flow. The whole journey is told by several flows in
  order, each starting where the last one ended, and never by one long
  flow.
- **The same made-up people appear throughout**, so the flows read as
  one story. Jane asks for the panel and a bed, Ali comes to one day
  and needs no decision, Tom asks for a bed alone, and Priya registers
  for the panel on Luma without our form.

The flows, by phase. Each phase's pull request isn't done without its
flows.

| Phase | Flow                             | What it shows                                                                                         |
| ----- | -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 2     | Signing up for one day           | Ali's form, the page after sending, and Ali on the conference's page                                  |
| 2     | Luma doesn't take a day          | The page after sending, with the day that didn't register and its link to Luma                       |
| 2     | Asking for the panel and a bed   | Jane's form with its extra questions, the page after sending, and Jane's sign-up on a supporter's page |
| 2     | Signing up twice                 | The page that says someone has already signed up                                                      |
| 2     | A request is received            | The "request received" email Jane gets                                                                |
| 3     | People waiting for a decision    | The notification, the sidebar's count, and Jane and Priya in the waiting list                         |
| 3     | Staff approve a panel place      | Jane's answers and the summary of her history, approving her place, and approving Priya's, who registered on Luma |
| 3     | Staff decline a panel place      | The Decline button, and the list afterwards                                                           |
| 4     | Staff approve a bed              | The Approve button and the "bed approved" email                                                       |
| 4     | Staff decline a bed              | The Decline button and the "bed declined" email                                                       |
| 4     | Choosing nights                  | The link from the email, the second form, and the "accommodation confirmed" email                     |
| 4     | Confirming the hotel             | The event message with its link, the page after pressing it, and the sign-up afterwards               |
| 4     | The hotel's list                 | The supporters list filtered to a night, and its download                                             |
| 4     | Staff change a sign-up           | Changing someone's nights, and the audit log's line                                                   |

## To do by hand before sign-ups open

These must be done before phase 2 goes live. Two aren't on Luma:

- Staff make the conference on the staff site, named "PauseCon London
  2027", with the identifier `pausecon-london-2027`. The form's code
  names its conference by that identifier.
- Whoever holds pausecon.org points it at `/pausecon-london-2027`,
  which replaces that site. Its menu had Past Editions, Apply to Speak
  and Sponsor, and the new page has none of them.

The rest are set by hand on Luma's website. The site can't set them.

- Name the five events for PauseCon London 2027. People see those
  names in Luma's confirmation emails and calendar invitations.
- Turn off "Send Automatic Reminders" on each of PauseCon's five
  events (Blasts, System Messages, Event Reminders, Manage).
- Add two questions to the lobby event, one whose label contains
  "postcode" and one whose label contains "First line of your
  address" (`plans/parliament-lobbying.md`).
- Settle Monday's start time. The event on Luma starts at 10am, and
  the organisers' schedule says 9:30am.
- Check the panel's event still requires approval.
- Make the five events public when sign-ups open. They're private
  while we test.

The New conference form reminds staff to turn off the reminders, as
every conference with several events needs it.

## PauseCon's page and forms

The organisers keep the wording of the page and of both forms in their
own documents, and they keep changing it. Those documents aren't
linked here, as this repo is public.

**Before building the page or either form, ask the person you're
working with for the latest version of each document:** the page's
copy, the sign-up form's questions, and the second form's questions.
Don't build from the summary below, or from an earlier copy. Where the
latest wording differs from this plan, say what differs and ask which
is right. The decisions below still hold over the organisers' wording:
the line under the mobile number, the first line of the address, the
box to hear from us, the link to our own march page, and refusing
under-18s the panel and a bed.

The page describes PauseCon, what to expect each day, the logistics,
how to sign up, the programme and past speakers. This is a summary of
the page and the sign-up form as they stood on 3 December 2026.

Four things in the page's copy need care:

- Under Location it has a note that the venues aren't booked. The page
  says "London." alone until they are.
- It has a button to download the programme as a PDF, to hide until
  there is one. The page leaves it out.
- Two of the past speakers, Tim Gowers and Shami Chakrabarti, have no
  line under their names. The organisers have photos of earlier
  PauseCons to add, and may have the speakers' too.
- It says daytime sessions start at 10am, and Monday's start is still
  to settle (above).

The sign-up form asks for:

- the days they're coming;
- whether they need accommodation;
- their name, email, mobile number and postcode, all required. Someone
  who lives abroad gives their country in place of a postcode. Under
  the mobile number the form says "For text updates about events", as
  the march form does, in place of the organisers' "So we can reach you
  on the day if plans change", which would limit the number to the days
  of PauseCon;
- the first line of their address, if they ticked the lobby
  (`plans/parliament-lobbying.md`);
- any access needs for the events, which is optional;
- agreement to the code of conduct, which is required;
- whether they want to hear from us. This box is optional, starts
  unticked, and uses the march form's wording: "Keep me in the loop
  about future campaigns by email, text and phone. (You can
  unsubscribe at any time.)"

Consent works as on April's march form, and the form's row in the
table of forms (#541) says so.

- Ticking the box is a yes to PauseAI UK Updates, our newsletter, by
  email and by text.
- Giving a mobile number is a yes to texts about events, whether or
  not they tick the box, because the form says that's what the number
  is for. So every number is on the Updates + Luma list by text. The
  march form's number is optional and this one is required. A number
  given at a Luma registration counts the same way, whether or not
  that event required it, so a required number here stands as those
  do.
- Someone who leaves the box unticked still gets event messages about
  PauseCon itself (#517), which need no consent, as they're about
  events the person signed up for.

It asks five more questions of people who ticked the panel or asked for
a bed: whether they're 18 or over, how they've been involved with
PauseAI, why they're concerned about AI, why they want to come, and
whether they've signed up for the march on 10 April.

Being 18 or over and signing up for the march are conditions for the
panel and a bed, as the page says. If someone answers that they aren't
18 or over, the form refuses the request. It tells them the panel and
the beds are for people aged 18 or over, and won't send while the panel
is ticked or a bed is asked for. They can still sign up for the other
days. The march question is a box they
must tick, with a link beside it to our own march sign-up page
(`/march`). The organisers' draft links to the march's page on Luma,
but ours also asks for a phone number and postcode, and whether they
want our newsletter. We take their word for the tick. The site doesn't check the tick against the march's
sign-ups.

The second form asks for their accessibility needs, the nights they'll
stay, and anyone they'd like to stay with. Beside the nights it says
that Tuesday night, after the lobby ends at 5pm, is really only for
people who can't get home that evening, and has very limited places.
They must press a button
confirming they'll come before they can send it. This is from an early
draft. The organisers have a finished version, which they'll share
once the venue and hotel are settled. Phase 4 uses that.

The form takes no payment. Separately, it invites a donation and
suggests £100, with a link to the one-off donation page on Stripe that
the site's donate page already uses (`ONE_OFF_URL` in
`app/(site)/donate/_components/DonateForm.tsx`). Giving or not giving
changes nothing about their bed, and the site records nothing about it
against their sign-up.

Two lines of the organisers' wording say every day waits for approval,
which is wrong, because only the panel does. The page says "Once your
place is confirmed, you'll get a Luma confirmation email for each day
you ticked", and the message after the form says "Once approved". The
organisers need to reword both. Luma confirms every other day as soon
as the person signs up. Until they do, the site has placeholders there
that say only the panel waits.

The organisers' documents also predate the official name. The form is
titled "PauseCon 2027", and its message after sending thanks people for
signing up to "PauseCon 2027". The page's heading is "PauseCon" over
"London - 27 February to 2 March 2027".

### The page's look

Five looks were mocked up, and the one chosen is the site's own, as
the march's page has it. The mockups aren't in the repo. Where a piece
looks like one of the march's, it uses the march's code, moved to the
kit if need be, never a copy of its CSS (`docs/style-guide.md`, "One
look, one piece of code").

The page, from the top:

- The site's header.
- The opening: a photo of the last PauseCon, darkened from the left,
  with the title over it at the left, as the march's is. "PauseCon" is
  in white with "London 2027" under it in the march's orange. Then the
  opening paragraph, the dates and "London" each beside an icon, and
  one "Sign up here" button in the march's orange.
- The five days as a strip: a white card that overlaps the bottom of
  the photo, a column for each day with its date over its name. On a
  phone it's a list.
- Bands that alternate cream and white. "What is PauseCon?" and "Who is
  PauseCon for?" each have the heading at the left and the text at the
  right.
- "What to expect", its six pieces three across, each a small heading
  over a paragraph, with no boxes.
- "Logistics", the heading at the left and its nine pieces two across
  at the right.
- "How to sign up", on the darker cream, with the organisers'
  paragraphs and a "Sign up here" button.
- "Programme": the introduction, a wide photo of everyone at the last
  PauseCon, then a row for each day with its date and name at the left
  and its paragraph at the right, and a "Sign up here" button.
- "Past speakers include": three across, each a round photo beside the
  name, the line about them and which PauseCons they spoke at.
- "Questions?", then the site's footer.

The form's page is one band of the darker cream, with a narrow column:
the conference's name as a link back to the page, "Sign up" as the
heading, the dates and the closing date, then the form in a white
card. The card has "Events", then "About you", then the five extra
questions in a tinted box of their own, then the box to hear from us,
the button and the privacy line. Each day is a tick box beside its
words, and each yes or no is a pair of buttons.

The storyboard's conference has the real name, "PauseCon London 2027",
so the page a flow shows and the email after it agree. Unit tests and
the gallery's examples can use any name.

## To test with Luma

Luma's documentation doesn't say this, so it needs a test against a
test event before phase 3: when the site approves or declines a
pending guest, does Luma email them?

Luma accepts a guest who leaves a required question unanswered, so the
form needn't send the panel's tick that they've signed up for the
march.

## Data protection

`docs/data-protection.md` needs a new entry for conference sign-ups.
It covers the days a person is coming, their answers, the decision on
their bed, their nights, and who they'd like to stay with.

Access and accessibility needs are health data, which the law protects
more strictly. Only staff see them, with the person's other answers on
the conference's page. The site doesn't send them to the venue or the
hotel, and they aren't in the download for the hotel. If the venue or
hotel needs to know, staff tell them. The entry must give a lawful
basis for holding them, and we should delete them soon after the
conference ends.

Erasing a person already deletes their sign-ups, because it deletes
their form entries. The privacy policy needs checking to see whether it
covers event sign-ups and accommodation.

## Alternatives considered

- **Airtable or Google Sheets, synced with the site.** This is how the
  last PauseCon was run, and the copies disagreed. Broadcasts also
  couldn't tell who was approved.
- **Luma for everything.** Luma can't ask for accommodation, because a
  bed isn't an event, and it can't record nights.
- **An outside form tool, such as Fillout, for the questions.** The
  organisers could change the questions without a developer. But the
  answers would be held outside the site.
- **One Approve button for the bed and the panel together.** The
  organisers want to approve the panel for some people they don't
  offer a bed.

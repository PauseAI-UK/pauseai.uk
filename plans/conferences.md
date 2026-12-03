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

`conferences`, `conference_events` and `conference_signups` are there
(`docs/domain-concepts.md`, "Conferences"). A row of
`conference_signups` is one person's sign-up to one conference, hung off
their form entry. It holds only what nothing else does: where their bed
stands, their nights, when they confirmed the hotel, their answers and
staff's note.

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

**The panel decision.** The site doesn't store it. Luma holds each
person's status for each event, and the Luma import already copies it
into `luma_guests.approval_status`. When staff press Approve or
Decline for a place, the site calls Luma's Update Guest Status, and
the next import brings the new status back. Storing it here as well
would give two copies that could disagree.

**The answers.** The second form's answers join the sign-up form's in
`answers`, each with its question as the person saw it, marked
`"form": "accommodation"`.

**Changes by staff.** Each decision, and each change staff make to a
sign-up, is recorded in the audit log.

**Other tables.** `notifications` gains a `conference_id` column, as
`watchers` has, so staff who watch a conference are notified about it.

## Phases

Each phase is one pull request, and each needs the one before it, so
they're built one after another. Phases 1 and 2 are done. Staff can set
up PauseCon London 2027, see its five events on one page, watch it, and
write to everyone going. The public can sign up at
`/pausecon-london-2027/sign-up`, anyone who asked for something that needs
approval has an email saying we'll reply, and staff see who has signed up,
but can't yet decide anything on the site. Phase 3 should follow within
two weeks of sign-ups opening, and phase 4 by mid-January, before we book
beds. Until phase 4, nobody's bed can be approved.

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

## To ask before phase 3

- **Whether broadcasts need a filter for a conference.** The button on a
  conference's page starts an event message by ticking its events in the
  Event filter, "going to any", so it finds people as Luma has them. A
  filter on the sign-up itself would find people by what only the sign-up
  says, such as everyone who signed up whatever Luma says of them, or
  everyone who signed up and isn't going to one of the events. Phase 4's
  three filters on a bed are of that kind. Ask whether it's needed, and
  for which messages, before building it.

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

These must be done before sign-ups open. Until staff make the conference
with its five events, the form's page says only that sign-ups aren't open
yet. Two aren't on Luma:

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

The page and the sign-up form are built from the documents as they stood
on 3 December 2026. The page's words are in its components
(`app/(march)/pausecon-london-2027/_components/`), and the form's in
`lib/content/pausecon-signup.ts`. When the organisers change a document,
ask the person you're working with for the latest version, and change
those to match. These decisions hold over the organisers' wording: the
line under the mobile number ("For text updates about events"), the first
line of the address for the lobby, the box to hear from us, the link to
our own march page, and refusing under-18s the panel and a bed.

For the organisers to settle, each a placeholder or a gap on the site
until they do:

- The venues. The page says "London." alone.
- The programme as a PDF. The page has no button for it.
- Shami Chakrabarti's line among the past speakers doesn't say which
  event she spoke at. The organisers have photos of earlier PauseCons to
  add.
- Monday's start. The page says daytime sessions start at 10am.
- Two lines of their wording say every day waits for approval, when only
  the panel does: "Once your place is confirmed, you'll get a Luma
  confirmation email for each day you ticked", under How to sign up, and
  "Once approved", in the message after the form. The site has
  placeholders there that say only the panel waits.
- The message after the form thanks people for signing up to "PauseCon
  2027", from before the official name.

**Before building the second form, ask for the latest version of its
document.** An early draft asks for their accessibility needs, the nights
they'll stay, and anyone they'd like to stay with. Beside the nights it
says that Tuesday night, after the lobby ends at 5pm, is really only for
people who can't get home that evening, and has very limited places. They
must press a button confirming they'll come before they can send it. The
organisers have a finished version, which they'll share once the venue
and hotel are settled. Phase 4 uses that.

No form takes payment. The page after the sign-up form invites a
donation from someone who asked for a bed, and suggests £100, with a
link to the one-off donation page on Stripe (`ONE_OFF_URL` in
`lib/content/donate.ts`). Giving or not giving changes nothing about
their bed, and the site records nothing about it against their sign-up.

## To test with Luma

Luma's documentation doesn't say this, so it needs a test against a
test event before phase 3: when the site approves or declines a
pending guest, does Luma email them?

Luma accepts a guest who leaves a required question unanswered, so the
form needn't send the panel's tick that they've signed up for the
march.

## Data protection

`docs/data-protection.md` has an entry for conference sign-ups. Phase 4
adds to it the nights and who they'd like to stay with.

Access and accessibility needs are health data, which the law protects
more strictly. The site sends them to no one: not Luma, the venue or the
hotel, and they aren't in the download for the hotel. If the venue or
hotel needs to know, staff tell them. Still to do:

- Show them, with the person's other answers, only to staff who see
  supporters, on the conference's page (phase 3).
- Delete them soon after the conference ends. Nothing does yet.
- The privacy policy's paragraph on conference sign-ups is a
  placeholder, for a person to word.

Erasing a person deletes their sign-ups, because it deletes their form
entries.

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

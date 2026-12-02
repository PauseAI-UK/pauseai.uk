# Conferences

## The problem

PauseCon 2027 is five events over four days. People sign up for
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

## PauseCon 2027, the first conference

The plan uses PauseCon 2027 as its example. Its five Luma events are:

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

The plan adds three tables.

### `conferences`

One row is one conference.

```sql
CREATE TABLE conferences (
  id bigserial PRIMARY KEY,
  -- Used in its web addresses, such as /staff/conferences/pausecon-2027. Never changes.
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  -- The nights people can ask to stay. Empty if the conference offers no beds.
  nights date[] NOT NULL DEFAULT '{}',
  created_by text NOT NULL REFERENCES staff_accounts (email),
  created_at timestamptz NOT NULL DEFAULT now()
);
```

| id  | slug          | name          | nights                               |
| --- | ------------- | ------------- | ------------------------------------ |
| 1   | pausecon-2027 | PauseCon 2027 | 26, 27 and 28 Feb, 1 and 2 Mar 2027 |

### `conference_events`

One row says that one Luma event belongs to one conference.

```sql
CREATE TABLE conference_events (
  conference_id bigint NOT NULL REFERENCES conferences ON DELETE CASCADE,
  luma_event_id text NOT NULL REFERENCES luma_events,
  PRIMARY KEY (conference_id, luma_event_id)
);
```

| conference_id | luma_event_id |
| ------------- | ------------- |
| 1             | evt-saturday  |
| 1             | evt-sunday    |
| 1             | evt-panel     |
| 1             | evt-monday    |
| 1             | evt-lobby     |

The table holds nothing else about the event. The event's name, date
and place are already in `luma_events`, which the Luma import fills.
The import will also record whether each event requires approval, in a
new column of `luma_events`.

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
  bed_decided_by text REFERENCES staff_accounts (email),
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
  person signed up, and whether Luma took them. It is written once and
  never changes. It holds one event per form entry today, so phase 2
  changes it to hold several.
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

**Other tables.** `watchers` and `notifications` each gain a
`conference_id` column, so staff can watch a conference and be
notified about it.

## Phases

Each phase is one pull request, and each needs the one before it, so
they're built one after another. Phases 1 and 2 must be live when
sign-ups open at the end of December. Phase 3 should follow within two
weeks, and phase 4 by mid-January, before we book beds. Until phase 4,
nobody's bed can be approved.

Two pull requests come first, and can be built at the same time as
each other and as phase 1.

- **Private events.** The Luma import brings in private events and
  records whether each event requires approval. Phase 1 needs it,
  because PauseCon's events are private while we test. It is under
  way.
- **Registering on Luma from a form.** The shared code that the
  march's form uses today changes in four ways. Phase 2 needs all
  four, and the march's form uses them at once.
  - `form_entry_luma` holds a row for each event, so one form entry
    can record several.
  - The site sends Luma the person's answers to the event's own
    questions, such as the lobby's postcode
    (`plans/parliament-lobbying.md`, A9).
  - The site adds a guest as pending when the event requires approval.
  - Trying Luma again. Luma allows 200 requests a minute, and the Luma
    import uses about 85 of them each time it runs. A conference
    sign-up makes a request for each event, so several people signing
    up in the same minute could go over. When Luma refuses a request
    for that reason, the site waits a moment and tries again, a few
    times, before giving up. The 12 march sign-ups that failed, all on
    2 November, were probably refused this way.

### Phase 1: conferences

- The `conferences` and `conference_events` tables.
- The Conferences page, the New conference form, and a conference's
  page showing its events and how many people are going to each.
- The button that starts an event message to everyone going.
- Watching a conference.

After this phase, staff can set up PauseCon 2027 and see its five
events on one page.

### Phase 2: signing up

Ask for the latest page copy and sign-up form questions before
starting ("PauseCon's page and forms", below).

- The `conference_signups` table.
- Shared code that records a sign-up and registers the person on Luma
  for each event they ticked, using the changes above.
- The page after sending, with a line for each day.
- The "request received" email, to anyone who asks for a bed or ticks
  an event that requires approval.
- PauseCon's public page at `/pausecon-2027`, with the organisers'
  page copy and the sign-up form on it. The form is a new row in the
  table of forms (#541), which says what its box and its mobile number
  mean for consent. We build the page with plain styling, and our
  designer restyles it afterwards.
- The conference's page lists the sign-ups, and a supporter's page
  shows theirs.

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
  them, like the link to write to their MP (#515).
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
| 1     | Staff set up a conference        | The New conference form, with its slug, nights and events, and the conference's page afterwards      |
| 1     | Writing to everyone going        | The button on the conference's page, and the event message it starts                                  |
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

## To do in Luma before sign-ups open

These are set by hand on Luma's website. The site can't set them. They
must be done before phase 2 goes live.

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

The New conference form reminds staff of the first of these, as every
conference with several events needs it.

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
the line under the mobile number, the box to hear from us, the link to
our own march page, and refusing under-18s the panel and a bed.

The page describes PauseCon, what to expect each day, the logistics
and past speakers, and has the sign-up form on it. This is a summary
of the forms as they stood on 2 December 2026.

The sign-up form asks for:

- the days they're coming;
- whether they need accommodation;
- their name, email, mobile number and postcode. Someone who lives
  abroad gives their country in place of a postcode. Under the mobile
  number the form says "For text updates about events", as the march
  form does, in place of the organisers' "So we can reach you on the
  day if plans change";
- the first line of their address, if they ticked the lobby
  (`plans/parliament-lobbying.md`);
- any access needs for the events, which is optional;
- agreement to the code of conduct, which is required;
- whether they want to hear from us. This box is optional, starts
  unticked, and uses the march form's wording: "Keep me in the loop
  about future campaigns by email, text and phone. (You can
  unsubscribe at any time.)"

Consent works exactly as on April's march form, and the form's row in
the table of forms (#541) says so.

- Ticking the box is a yes to PauseAI UK Updates, our newsletter, by
  email and by text.
- Giving a mobile number is a yes to texts about events, whether or
  not they tick the box, because the form says that's what the number
  is for.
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
stay, and anyone they'd like to stay with. They must press a button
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
as the person signs up.

## To test with Luma

Luma's documentation doesn't answer these, so each needs a test against
a test event before the phase that relies on it.

- What does Luma answer when we go over its limit of requests, and
  does it say how long to wait? (Phase 2)

- When the site adds a guest to an event that requires approval, is
  the guest pending, or does Luma approve them because a host added
  them? The add-guests call accepts an approval status, which the site
  would set to pending. (Phase 2)
- Does Luma accept a guest added by the site to a private event?
  (Phase 2)
- If an event has a required question and the site sends no answer to
  it, does Luma refuse the guest? (Phase 2) The panel's Luma event has
  one today, a required tick that they've signed up for the march. So
  the shared code must let a form send an answer to any of an event's
  questions, matched by its label, and PauseCon's form sends that
  tick.
- When the site approves or declines a pending guest, does Luma email
  them? (Phase 3)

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

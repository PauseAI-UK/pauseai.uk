# Parliament lobbying days

On a lobbying day, supporters go to Parliament to meet their own MPs.
The first is PauseCon's Tuesday, 2 March 2027, but this plan is for any
lobbying day. For each supporter:

- They sign up on the day's Luma event, giving their postcode, so we
  know their MP. Someone whose answer finds no MP, such as a visitor
  from abroad, simply has no MP. They can't meet an MP as a
  constituent, and help run the day instead, stewarding for instance.
  The site needs nothing more about them.
- An event message (#517) asks them to write to their MP on the day's
  campaign, saying they're coming and asking to meet. Staff make the campaign and write its
  letter (#525, #516). Its ask is an event ask, such as "Meet
  constituents in Parliament on 2 March 2027".
- Staff record each MP's answer from their reply, in the campaign's
  list of replies to check (#553).
- Later event messages say different things depending on where the
  reader's MP stands on the ask (#536), with their MP's name and a link
  to write to them (#515).
- On the day, each constituent fills in a green card in Central Lobby,
  asking their MP to come out and meet them, and Parliament's staff
  take it to the MP. An MP isn't always free to come out, which is why
  writing beforehand matters.

An MP's answer is shared by everyone who wrote to them, as an MP who
agrees to come out meets all their constituents who are there. If an
MP will meet some constituents and not others, the answer's note says
so.

## The first line of their address

An MP's office wants a constituent's address before it takes their
letter seriously, so the campaign's public page asks for the first
line of it before the letter, and the supporter can change it on the
form before sending. The link to write to their MP (#515) fills in
their name and postcode, but the site doesn't have their address, so
they'd still be stopped to type it.

So the lobby's Luma event asks for the first line of their address, as
it asks for the postcode, and so does PauseCon's form 1 for those who
tick the lobby. The link fills it in. The form still shows it, to
change or confirm. Where it's missing, the form asks for it first.

PauseCon's lobby event on Luma has no questions yet. It needs two
added, one whose label contains "postcode" and one whose label
contains "First line of your address". That's for whoever runs the
event to do in Luma.

The Luma question's label is the campaign form's own, "First line of
your address", and the import takes the answer to any question whose
label contains it, as it takes any containing "postcode". A line in
`docs/` says so, for whoever sets up the next lobbying event, and an
event's staff page warns when it asks for a postcode but has no
question the import takes as an address.

The address becomes one of the things the site knows about a
supporter, beside their postcode, phone and town (the
`supporter_contact` view), from each source that has it: Luma's
answer, and our forms, whose entries already keep it
(`form_entries.address`) though nothing gathers it yet. Their page
shows it, with where it came from, and the link fills in the latest.
So anyone who has written to their MP before gets theirs filled in
too.

## Still to build

- A9. Our forms send Luma the answers to an event's registration
  questions, so a sign-up on PauseCon's form fills in the lobby's
  postcode and address questions (`plans/conferences.md`). Luma
  takes answers by each question's ID, so the site first reads the
  event's questions (Get Event's `registration_questions`), finds the
  ones whose labels it knows, and sends only those. An event without
  an address question gets no address. Luma's docs don't say whether
  an unknown question ID fails the call, so it never sends one, and a
  test against a test event checks both cases.
- A20. A supporter's address. The Luma import keeps the answer to
  "First line of your address", the address joins what the site knows
  about a supporter from Luma and our forms, their page shows it, and
  the link to write to their MP fills it in. With the line in `docs/`
  and the staff page's warning. It can start now, and helps every
  campaign's link.
- A21. New campaign's form lets staff edit the slug, which is in the
  campaign's public address, `/campaigns/<slug>`. It's filled in from
  the title as now, and fixed once the campaign is made.
- A16. An event's staff page can show its guests grouped by MP, with
  where each MP stands on an ask staff pick. It shows who has which MP,
  not the groups themselves (Q41).
- A17. The broadcast's "Link to write to MP" offers staff-made
  campaigns. #525 left its menu listing only the code's campaigns;
  check whether a later change has fixed it.

Later: Claude Haiku suggesting each MP's answer from their reply, for
staff to confirm. The site already calls Claude for the press survey,
but MPs' replies name constituents, so `docs/data-protection.md` and the
privacy policy need saying so first.

## Personal data

The first line of a person's address gains uses: kept from Luma, shown
to staff on their page, and filled into a letter to their MP. Our forms
already keep it, but only with their letter.
Whether they have an MP is worked out from the postcode the site
already keeps. An MP's answer is about the
MP, as every ask's is. Before anything is built, this section will say
what that does to `docs/data-protection.md`, to the privacy policy and
to erasure.

## Open questions

Q41. Groups. PauseCon's page describes each constituent asking for
their own MP by green card, and doesn't mention groups. Do people need
putting into groups at all, for instance one group for each MP with a
leader? If the site should make them, it needs groups it keeps, each
with its people and perhaps a leader, staff placing each guest in one,
and a broadcast field for "your group".

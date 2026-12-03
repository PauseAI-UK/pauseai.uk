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
line of it before the letter. The lobby's Luma event asks for it, as
it asks for the postcode, and so does PauseCon's form for those who
tick the lobby. The site keeps it from each, and the link to write to
their MP (#515) fills it in (`docs/domain-concepts.md`, "The questions
an event asks").

## Still to build

- A22. Drop `form_entries.address`. The first line is kept in
  `form_entries.address_first_line`, and the old column stays only
  because the code live before that change wrote it. Once that change
  is live, a migration copies across any first line an entry has in
  the old column alone, written while it deployed, and drops the
  column.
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

Whether a supporter has an MP is worked out from the postcode the site
already keeps. An MP's answer is about the MP, as every ask's is.
Before A16 or the suggested answers are built, this section will say
what each does to `docs/data-protection.md`, to the privacy policy and
to erasure.

## Open questions

Q41. Groups. PauseCon's page describes each constituent asking for
their own MP by green card, and doesn't mention groups. Do people need
putting into groups at all, for instance one group for each MP with a
leader? If the site should make them, it needs groups it keeps, each
with its people and perhaps a leader, staff placing each guest in one,
and a broadcast field for "your group".

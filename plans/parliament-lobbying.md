# Parliament lobbying days

On a lobbying day, supporters go to Parliament to meet their own MPs.
The first is PauseCon's Tuesday, 2 March 2027, but this plan is for any
lobbying day. For each supporter:

- They sign up on the day's Luma event, giving their postcode, so we
  know their MP. People from abroad give their country instead, and
  come along in a group with a constituent.
- An event message (#517) asks them to write to their MP on the day's
  campaign, asking for a meeting. Staff make the campaign and write its
  letter (#525, #516). Its ask is an event ask, such as "Meet
  constituents in Parliament on 2 March 2027".
- Staff record each MP's answer from their reply, in the campaign's
  list of replies to check.
- Later event messages say different things depending on where the
  reader's MP stands on the ask (#536), with their MP's name and a link
  to write to them (#515).
- On the day, they go in groups, by constituency or nearby.

An MP's answer is shared by everyone who wrote to them, as an MP who
agrees to meet meets the group. If an MP will meet some constituents
and not others, the answer's note says so.

## Still to build

- A9. Our forms send Luma the answers to an event's registration
  questions, so a sign-up on PauseCon's form fills in the lobby's
  postcode question (`plans/pausecon-2027.md`).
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

The new thing kept about a person is whether they live in the UK,
worked out from their postcode or country. An MP's answer is about the
MP, as every ask's is. Before anything is built, this section will say
what that does to `docs/data-protection.md`, to the privacy policy and
to erasure.

## Open questions

Q41. Groups. How were people put into groups at the last lobbying day,
and how were they told which group they were in? If the site should
make the groups, it needs groups it keeps, each with its people and
perhaps a leader, staff placing each guest in one, and a broadcast
field for "your group".

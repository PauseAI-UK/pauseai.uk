# Shared conditions: one set about supporters, one about MPs

This plan follows #525 (staff make a campaign), which changes the
conditions menu and the campaigns. It starts once #525 has merged.

## What staff see today

Staff choose people in two places, and each works its own way.

**Who something goes to.** A broadcast goes to supporters chosen with the
supporters list's filter bar, and a mailing goes to MPs chosen with the
politicians list's filter bar. The politicians list's Ask filter is a
hierarchy: staff pick an ask, then the answers under it, such as "everyone
asked", then "no reply yet" or "any reply", then under that "signed" or
"declined". The filter bar is the same component on every staff list, and
what it finds is worked out in the database.

**Which parts of a letter a reader sees.** In the letter editor, "Only
those who…" and "Except those who…" make a part of a letter show only to
some readers. That menu is a separate component, the conditions menu.
What it offers depends on the letter:

- a broadcast: has an MP, wrote to their MP in a campaign, registered for
  an event;
- a mailing to MPs, and a campaign's letter: gave an answer to an ask,
  one flat list per ask, without the "no reply yet" or "any reply" levels
  the filter bar has.

Whether a reader sees a part is worked out in the browser and at send
time, in JavaScript, from a list of the conditions each reader meets.

So the same fact is written twice. "Wrote to their MP in campaign Y" is a
supporters filter, with its own query, and a broadcast condition, with
another query that copies its joins. The same goes for "registered for
event Z", "has an MP" and "answered ask X". The two kinds of "answered ask
X" don't even offer the same answers. The MP fields a letter can fill in,
such as the MP's name and constituency, are written three times, once each
for broadcasts, mailings and campaign letters, under different names.

On a phone, the conditions menu is two boxes side by side, 22rem and 21rem
wide, about 43rem in all, with no phone layout of its own, so together
they're wider than a phone's screen. It reaches left from its button to
keep the choices on screen. The filter bar's menus are one column, at most
as wide as the screen.

## What changes

### One catalogue of supporter conditions, one of MP conditions

A condition is defined once, in one place, with everything every use of it
needs:

- its words, as a filter and as a part of a letter;
- where it sits in the hierarchy (the ask, then the answers under it);
- the SQL that finds everyone who meets it, for the lists and for who a
  broadcast or mailing goes to;
- how to tell whether one reader meets it, for the parts of a letter.

The supporter catalogue holds: wrote to their MP in a campaign, registered
for an event, has an MP, and the supporters list's other filters (way of
contact, nation, when they first came, and so on).

The MP catalogue holds: their answer to each ask, with the filter bar's
hierarchy (everyone asked, no reply yet, any reply, each answer, never
asked), and the politicians list's other filters (party, nation, house,
flags).

The lists' filter bars are built from these catalogues, so the lists look
and work as they do now.

### Each letter offers the conditions that fit it

A letter's reader is a supporter or an MP, and each letter has the other
one too:

| Letter            | The reader | The other one                     |
| ----------------- | ---------- | --------------------------------- |
| Broadcast         | supporter  | the supporter's MP, if they have one |
| Mailing           | MP         | none                              |
| Campaign's letter | MP         | the supporter writing it          |

So a broadcast's parts can depend on the reader and on the reader's MP.
For example, a part shows only to readers whose MP hasn't signed the
pause letter, asking them to write. A campaign's letter can depend on the
MP, as it does now, and on the supporter writing it. For example, it has
one paragraph for someone who came to an event and another for someone
who didn't. A mailing depends on the MP alone.

The menu groups the conditions by whom they're about, "The reader" and
"Their MP" for a broadcast, so it's always clear which person a condition
asks about.

### One menu

The letter editor's "Only those who…" and "Except those who…" become the
filter bar's menu: the same component, the same hierarchy and the same
look, opening to one column that fits a phone. The conditions menu's own
component and CSS go. A part of a letter keeps the condition it was given,
so letters already written still work (see "Letters already written").

### One set of MP fields

The fields a letter fills in about an MP (salutation, name, constituency,
party, house) are defined once, under one set of names, with one table of
labels, and filled in by one function. Broadcasts use them for the
reader's MP, mailings and campaign letters for the MP written to. The
broadcast's "Link to write to MP" stays a broadcast field, as only a
broadcast has a supporter to fill it in for.

## Letters already written

Letters keep their conditions as text in the database: in broadcasts,
mailings and campaign letters. Today a broadcast's conditions look like
`wrote:pause-treaty` and a mailing's like `frontier-ai-letter:signed`. The
new conditions get one format, with whom they're about in front, for
example `mp:answer:frontier-ai-letter.signed` or
`reader:wrote:pause-treaty`.

A migration rewrites the conditions in every stored letter to the new
format, so nothing reads two formats. It changes no one's data, only the
letters' text, and a test runs it on a copy of each kind of letter. This is
the one migration in the plan, and its number waits until the work is
ready, as other PRs' migrations are in flight.

## The code it shares

These go:

- the broadcast conditions' own queries (`partsOf` and `mpsOf` in
  `lib/broadcasts/recipients.server.ts`), which copy the supporters list's;
- the mailing's own list of answer conditions (`answerChoices` in
  `lib/mailings/recipients.server.ts`);
- the second "not" marker (`NOT_CONDITION` in `lib/mailings/doc.ts`, the
  same `!` as the lists' `NOT`);
- the conditions menu (`ConditionMenu.tsx` and its CSS);
- two of the three MP field sets and their labels.

What's left is the two catalogues, the filter bar and its menu, and the
letter's code that keeps or drops a part, which is shared already.

## Personal data

A campaign's letter that depends on what the supporter writing it has done
puts that in a letter to their MP, such as that they came to an event. The
supporter sees the letter before sending it and can change it, as they can
now, so nothing is sent they haven't read. It's a new use of what we hold
about them, though, so `docs/data-protection.md` and the privacy policy say so before it
ships. A broadcast that
depends on the reader's MP uses only what's public about the MP and what
we already hold about the reader.

## Order of work

Each step is a PR that works on its own:

- **S1. One menu.** The letter editor uses the filter bar's menu with
  today's conditions. Fixes the phone layout, and gives campaign letters and
  mailings the ask hierarchy.
- **S2. The two catalogues.** The lists' filters and the letters'
  conditions come from them, with the migration that rewrites stored
  conditions. Broadcasts gain their MP's conditions, and campaign letters
  gain the supporter's.
- **S3. One set of MP fields.**

## Open questions

- **Q3. The supporter's conditions in a campaign's letter.** Do we want
  them at all, given the personal data above, or should a campaign's letter
  depend on the MP alone, as now?
- **Q4. Which supporter conditions.** Every filter on the supporters list,
  or only the few a letter is likely to use: wrote in a campaign,
  registered for an event, has an MP?

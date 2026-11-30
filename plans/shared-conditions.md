# Standard fields and conditions for supporters and MPs

Staff write three kinds of letter in the same editor: a broadcast to
supporters, a mailing to MPs, and a campaign's letter, which a supporter
sends to their MP. Each kind has its own fields and conditions, written
separately. None of them works like the filters on the supporters and
politicians lists, though the filters ask the same questions about the
same people.

This plan gives supporters one standard set of fields and conditions, and
MPs another. Every letter uses them, and the editor's conditions menu
works like the lists' filters.

The work waits for #525 (staff make a campaign), which changes the
conditions menu and where campaigns come from.

## The words used here

- A **field** is a slot in a letter that's filled in for each reader, such
  as "First name".
- A **part** is a stretch of a letter that only some readers get. Its
  **condition** says who gets it, as in "Only for those who signed
  ControlAI's letter" or "Except those who have an MP".
- A **filter** narrows the supporters list or the politicians list, such
  as Party, or an ask with an answer.
- **MP** here means any politician a mailing can go to, a Lord or an MSP
  as much as an MP. A broadcast's reader and a campaign's letter have MPs
  alone.

## Today

| Letter            | Its reader  | Fields                                                         | A part can be for those who…                                                         |
| ----------------- | ----------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Broadcast         | a supporter | First name, Name, MP's name, Constituency, Link to write to MP | have an MP, wrote to their MP in a campaign, or registered for an event              |
| Mailing           | an MP       | Salutation, Name, Constituency, Party, House                   | gave one answer to an ask, such as signed                                             |
| Campaign's letter | an MP       | Salutation, MP's name, Constituency, Sender's name             | gave one answer to an ask                                                             |

The lists' filters ask the same questions. The supporters list filters by
the event someone registered for, by whether they wrote in a campaign, and
by their MP, with "Any MP" for everyone who has one. The politicians list
filters by an ask, and then by where each politician stands on it, in a
hierarchy:

```
Edinburgh conference
  Everyone invited
    Invited (no reply)
    Any reply
      Going
      Declined
      Other reply
  Never invited
```

Five things are wrong with this.

1. **The same question is written twice, and the two can disagree.** "Wrote
   to their MP in a campaign" is a supporters filter and a broadcast
   condition. Each has its own words and its own database query. The
   filter lists the campaigns in the code, and the condition lists the
   campaigns in the database, so a campaign staff make with #525 shows in
   one and not the other. "Registered for an event", "has an MP" and
   "answered an ask" are each written twice in the same way.
2. **A condition is cruder than the filter.** A part can be for MPs who
   signed. It can't be for MPs who haven't replied, or who were never
   asked, though the filter finds both.
3. **Each letter has only its own conditions.** A broadcast can't have a
   part for readers whose MP signed a letter, because only letters to MPs
   have that condition.
4. **The MP's fields are written three times,** once for each kind of
   letter, with their own names and labels. In a saved broadcast `name` is
   the reader's name, and in a saved mailing it's the MP's.
5. **The conditions menu doesn't fit a phone.** It opens as two boxes side
   by side, 43rem wide in all, which is wider than a phone's screen. The
   storyboard's phone frames show what happens.
   - On a campaign's letter, the menu's counts are cut off at the right.
     Once an ask is opened, its answers fill the screen and push the menu
     off the right edge.
   - In a broadcast, the frame taken with the menu open doesn't show the
     menu at all, though the desktop frame does. That's in the flow "An
     email asking readers to write to their MP". I haven't found out where
     the menu goes.

   On a desktop, a campaign's letter cuts the menu's counts off as well,
   and an ask's answers open over the sidebar. #525 changes which way the
   menu reaches there. The lists' filter menus are one box, and their
   phone frames fit.

## What changes

### Two standard sets

|             | Fields                                       | Conditions                                                                                    |
| ----------- | -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| A supporter | First name, Name                             | has an MP; wrote, or didn't write, to their MP in a campaign; registered for an event         |
| An MP       | Salutation, Name, Constituency, Party, House | where they stand on an ask, with every level of the hierarchy above                           |

Each field and each condition is written once, with its name, its words
and where its value comes from.

### Each letter uses the sets for the people it has

| Letter            | Its reader  | Who else it has              |
| ----------------- | ----------- | ---------------------------- |
| Broadcast         | a supporter | the reader's MP, if they have one |
| Mailing           | an MP       | no one                       |
| Campaign's letter | an MP       | the supporter sending it     |

A **broadcast** offers the supporter's set for its reader and the MP's set
for the reader's MP. So it gains the MP's salutation and party, and parts
that depend on where the reader's MP stands on an ask. For example, a part
only for readers whose MP hasn't signed the pause letter could ask them to
write. A text's second version, for some readers only, is chosen by a
condition from the same sets.

A **mailing** offers the MP's set. It gains the hierarchy's other levels,
so a part can be for everyone asked, for those with no reply yet, for
those with any reply, or for those never asked.

A **campaign's letter** offers the MP's set, as a mailing does. What it
can offer about the supporter sending it is a harder question, with its
own section below.

Where a letter has two people, each field and condition says whose it is,
as "MP's name" does today.

### A condition is a filter with a value chosen

"Signed ControlAI's letter", in a mailing, is the politicians list's Ask
filter set to that letter, with Signed chosen under it. "Registered for
the London protest", in a broadcast, is the supporters list's Event filter
set to that event. So a condition takes its choices, its hierarchy and its
words from the filter, and nothing about it is written a second time.

Who meets a condition is worked out by the list too. Today each kind of
letter does that itself. A mailing reads each MP's answers and compares
them in its own code, and a broadcast runs its own queries for campaigns
and events. After this change, one query asks the database which
conditions each of a letter's readers meets, using the SQL the list
already uses for that filter. The rest is as now. The editor, the preview
and sending are given the conditions each reader meets, and keep or drop
each part by them.

A condition then can't mean one thing in a letter and another on the
list. The choices are the same in both places too, so a campaign staff
make shows in both.

Not every filter becomes a condition. A filter is offered in letters once
it has the words a part's box needs, such as "Only for those who
registered for the London protest". To start with, those are the
conditions letters have today and the Ask filter's other levels. Another
filter, such as Party or Nation, is added by giving it those words.

I'm not sure this is fast enough for supporters. The menu says how many
readers each choice covers, for every event and every campaign, and
working that out with the list's SQL means one check for each reader and
each choice. For MPs that's about 650 readers and a few dozen choices,
which I expect to be quick. For supporters it's thousands of readers and
every event. Before building it I'd measure it on made-up data of
production's size. If it's slow, the menu would count a group's choices
only when the group is opened.

### Except

"Everyone except…" opens the same choices as "+ Only those who…", with the
same hierarchy. A part made with it goes to every reader the choice
doesn't find, as it does today, and as Except does on the lists. It's
saved as today, with `!` before the condition's name. For the Frontier AI
letter, in a mailing:

| Everyone except… | Who gets the part                                                                |
| ---------------- | -------------------------------------------------------------------------------- |
| Signed           | those who declined, gave another reply, haven't replied, or were never asked     |
| Any reply        | those who haven't replied, and those never asked                                 |
| Everyone asked   | those never asked, the same as "Only those who…" with Never asked                |
| Never asked      | everyone asked, the same as "Only those who…" with Everyone asked                |

So two of the levels can each be said two ways, which does no harm.

A part has one condition, and a part can't be inside another. So one part
can't be for those who were asked and haven't signed, because Except with
Signed takes in those never asked too. The lists can find them, by ticking
several answers. A part that ticks several levels is left for later.

**A condition about the reader's MP never takes in a reader with no MP.**
In a broadcast, some readers have no MP we know of. "Only those whose MP
signed" doesn't find them. Except, read literally, would. But a part about
someone's MP almost always names the MP, and the site refuses to schedule
a field about an MP where a reader without one would see it. Staff
couldn't get round that, as a part can't also say "and has an MP".

So Except, with a condition about the reader's MP, goes to the readers
whose MP the choice doesn't find, and never to a reader with no MP. Its
box says who that is in its own words, such as "Only for those whose MP
hasn't signed the Frontier AI letter". A field about the reader's MP can
then go in any part whose condition is about their MP, where today it can
go only in the part for those who have one. Readers with no MP are still
reached with "Except those who have an MP".

This is the one rule the code that keeps or drops a part has to learn. A
reader meets Except with an MP's condition when they have an MP and that
MP doesn't meet it. In a mailing or a campaign's letter every reader is an
MP, so nothing changes there.

### The conditions menu works like "+ Filter"

The editor keeps its two buttons, "+ Only those who…" and "Everyone
except…". Each opens one box, as "+ Filter" does on a list, with a row for
each group: "wrote to their MP", "registered for", and each ask. Pressing
a row opens its choices under it, indented as the list indents them. The
events keep their search box, and each choice still says how many readers
it covers. There's no second box, so the menu is one column that fits a
phone.

The list of choices, with its indents and its search box, is already one
component that both menus use. The rows that open in place become shared
as well. The two-box layout, its CSS and #525's code that chooses which
way the boxes reach are deleted. One difference stays. A choice in a
list's filter is a link that changes the page's address, and a choice in
the editor is a button that changes the letter.

### One set of MP fields

Salutation, Name, Constituency, Party and House are written once, with one
label each, and filled in by one function. A broadcast offers them for the
reader's MP, where today it has only the name and constituency. "Link to
write to MP" stays a broadcast's alone, as only a broadcast has a reader
who can follow it.

## The sender of a campaign's letter

You asked for the broadcast's conditions on a campaign's letter. The
obstacle is that the site doesn't know who the sender is when it writes
their letter. The form has only what they type, which is a name, a
postcode and an email address. A supporter who comes from a broadcast's
"Link to write to MP" is no different. The link fills in their name and
postcode and tells the form nothing else, on purpose, so a forwarded link
gives nothing away.

| Option                                         | What people would notice                                                                                                                                                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O1. Leave the sender's conditions out          | A campaign's letter offers the MP's fields and conditions and "Sender's name", as now.                                                                                                                                 |
| O2. Only for a supporter who comes by a link   | A supporter who follows "Link to write to MP" gets a letter that can depend on what they've done, such as a paragraph for those who came to an event. Anyone else gets the letter as someone who has done nothing.    |
| O3. For whoever's email address is typed       | Anyone could type someone else's address and read, in the draft letter, what that person has done. This one isn't safe.                                                                                               |

I recommend O1 for now. O2 can follow when a campaign needs it. It means
the link tells the form who the reader is, which is a change to how the
links keep people's details private, and deserves its own plan.

## What's stored

There's no new table. A letter is saved as it is today, with each field
and each part's condition kept by name.

**Conditions keep their names.** No saved letter changes for them. The
hierarchy's other levels are new names beside the old ones:

| A part for those who…              | Its condition, as saved        |               |
| ---------------------------------- | ------------------------------ | ------------- |
| signed the Frontier AI letter      | `frontier-ai-letter:signed`    | as today      |
| gave it any reply                  | `frontier-ai-letter:replied`   | new           |
| were asked and haven't replied     | `frontier-ai-letter:invited`   | new           |
| were asked at all                  | `frontier-ai-letter:asked`     | new           |
| were never asked                   | `frontier-ai-letter:never`     | new           |
| wrote in the pause treaty campaign | `wrote:pause-treaty`           | as today      |
| registered for an event            | `event:<the event's Luma ID>`  | as today      |
| have an MP                         | `has:mpName`                   | as today      |

The code says once which filter and value each name stands for. A
broadcast can then hold an answer's condition beside `wrote:` and
`event:`, so an ask's identifier can't be `wrote`, `event` or `has`. A
new ask's identifier ends in its month and year, so none is, and a check
keeps it so.

**The MP's fields get one name each.** This is the one change to saved
letters, and it's in the last step.

| Field              | In a broadcast today | In a mailing or campaign's letter today | After                         |
| ------------------ | -------------------- | --------------------------------------- | ----------------------------- |
| The MP's name      | `mpName`             | `name`                                  | `mpName`                      |
| Their constituency | `mpConstituency`     | `constituency`                          | `mpConstituency`              |
| Their salutation   | none                 | `salutation`                            | `mpSalutation`                |
| Their party        | none                 | `party` (mailings)                      | `mpParty`                     |
| Their house        | none                 | `house` (mailings)                      | `mpHouse`                     |
| The sender's name  | none                 | `sender` (campaign's letters)           | `name`, as a supporter's is   |

Broadcasts keep their names, so nothing saved for a broadcast changes. A
migration renames the fields in each saved mailing and campaign's letter.
It renames them in the values kept with each mailing's copies too, which
sending and the pages read. It changes no one's details.

**What isn't stored.** Who meets a condition is worked out from the lists
each time the editor opens and each time copies are made. As now, a copy
keeps the values and conditions its reader had when it was made.

## Personal data

A broadcast part that depends on where the reader's MP stands uses the
MP's public record, and the link from a supporter's postcode to their MP,
which broadcasts already use for the MP's name. When this is built,
`docs/data-protection.md` is checked, and widened if its line on
broadcasts doesn't cover choosing what a supporter is sent by their MP.

O2 would be a new use of what we hold about a supporter. It would put
what they've done into a letter to their MP, which they read and can
change before sending. It would need `docs/data-protection.md` and the
privacy policy to say so first.

## The work, as three pull requests

Each works by itself and can merge before the next starts.

- **The menu.** The conditions menu becomes one box that works like
  "+ Filter", with today's conditions. The storyboard's frames of the menu
  open, in a broadcast and in a campaign's letter, show all of it on a
  phone. No migration.
- **Conditions from the lists' filters.** The lists work out who meets a
  condition. Broadcasts gain the MP's conditions for the reader's MP, and
  mailings and campaign's letters gain the hierarchy's other levels. The
  letters' own queries and comparisons are deleted. No migration.
- **One set of MP fields.** This has the migration that renames them.

## To settle

- **Q3. The sender of a campaign's letter.** O1, O2 or O3 above. I
  recommend O1.
- **Q4. Other filters as conditions.** Should Party and Nation be
  conditions from the start, or wait until a letter needs them? I'd wait.
- **Q5. Renaming the MP's fields.** Is the last table right, with
  broadcasts' names kept and mailings' and campaign's letters' renamed to
  match?

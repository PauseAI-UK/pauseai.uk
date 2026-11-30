# Standard fields and conditions for supporters and politicians

Staff write three kinds of letter in one editor. Each kind has its own
fields, which are filled in for each reader, such as "First name". Each
has its own conditions, which say who a part of the letter is for, such as
"Only those who signed". The supporters and politicians lists have filters
that ask the same questions, and those are built separately again.

This plan makes one set of fields and conditions for supporters and one
for politicians, taken from the lists' filters. Every letter uses them.

It starts once #525 (staff make a campaign) has merged. Nothing in it
needs a migration.

## What staff will notice

| Letter                                          | Fields, which stay as they are                                           | A part can be for, today                                                | New                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------ |
| Broadcast, to supporters                        | the reader's name, their MP's name and constituency, Link to write to MP | those who have an MP, wrote in a campaign, or registered for an event   | a part can also depend on where their MP stands on an ask    |
| Mailing, to politicians                         | the politician's salutation, name, constituency, party and house         | those who gave one answer to an ask, such as Signed                     | a part can be for any level of an ask, shown below           |
| Campaign's letter, from a supporter to their MP | the MP's salutation, name and constituency, and the sender's name        | MPs who gave one answer to an ask                                       | a part can be for any level of an ask                        |

The levels are the ones the politicians list shows under an ask:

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

So a part can be for politicians who haven't replied, or who were never
asked. Today it can only be for those who gave one answer.

**The menu changes too.** "+ Only those who…" and "Everyone except…" each
open one box that works like "+ Filter" on a list. It has a row for each
group, such as "registered for" or an ask. Pressing a row opens its
choices under it, indented as above. Today the menu is two boxes side by
side. On a phone that's cut off at the right, and opening an ask pushes
the menu off the screen. On a desktop a campaign's letter cuts it off too.

## How it works

**A condition is one of the lists' filters, with a value chosen.** "Signed
ControlAI's letter" is the politicians list's Ask filter, set to that
letter, with Signed chosen. "Registered for the London protest" is the
supporters list's Event filter, set to that event. The condition takes its
choices, its levels and its words from the filter.

**The list works out who meets it.** One query asks the database which
conditions each reader meets, using the SQL the list already uses. Today
each kind of letter has its own queries for this, and they can disagree
with the list. For example, the supporters list offers the campaigns in
the code, and a broadcast's conditions offer the campaigns in the
database, so a campaign staff make with #525 shows in one and not the
other. The letters' own queries are deleted.

**Only some filters are conditions.** To start with, they're the
conditions letters have today, and the Ask filter's other levels. Another
filter, such as Party, becomes a condition by giving it the words a part's
box needs.

**A politician's fields are written once.** Each letter offers the ones
it offers today, so no letter gains a field. A mailing has all five:
salutation, name, constituency, party and house. A campaign's letter has
the MP's salutation, name and constituency. A broadcast has the name and
constituency of the reader's MP. Today each letter has its own list, its
own labels and its own code to fill them in.

## Except

"Everyone except…" means every reader the choice doesn't find, as it does
today. So Except with Signed is everyone who declined, gave another reply,
hasn't replied or was never asked.

There's one special rule, for a broadcast. Some readers have no MP we know
of. A condition about the reader's MP never takes them in, with Only or
with Except. So "Everyone except those whose MP signed" goes to readers
whose MP hasn't signed, and its box says that: "Only for those whose MP
hasn't signed…". Without the rule, the part would go to readers with no
MP, and the site refuses to schedule an MP's name where they'd see it.
Readers with no MP are reached with "Except those who have an MP", as now.

## What's saved

Nothing that's saved today changes.

- **Conditions** keep their names, such as `frontier-ai-letter:signed`
  and `wrote:pause-treaty`. The new levels get names beside them:
  `frontier-ai-letter:replied`, `:invited`, `:asked` and `:never`.
- **Fields** keep their names. A field about the letter's reader has a
  plain name, and a field about anyone else says who they are, as
  `docs/domain-concepts.md` says ("A field's name says whose it is").
- **Who meets a condition** isn't saved. It's worked out when the editor
  opens and when copies are made. As now, a copy keeps what its reader
  met when it was made.

## Left out

- **Parts that depend on the sender of a campaign's letter,** such as a
  paragraph only for those registered for a lobby day. Staff can make a
  campaign of its own for them instead, and send its link to the event's
  guests. A campaign's letter keeps its parts about the MP, as each
  sender has a different MP.
- **A part for several levels at once,** such as asked and not signed.
  The lists can tick several answers, and a part has one condition.

## Not sure yet

- **Whether it's fast enough for broadcasts.** The menu says how many
  readers each choice covers. With the list's SQL, that's a check for
  every reader and every event. I'd measure it on made-up data of
  production's size first. If it's slow, the menu would count a group
  only when it's opened.
- **Where a broadcast's menu goes on a phone.** The storyboard's phone
  frame with it open doesn't show it at all. The first pull request finds
  out.

## Personal data

A broadcast part about the reader's MP uses the MP's public record, and
the link from a supporter's postcode to their MP, which broadcasts already
use for the MP's name. When it's built, `docs/data-protection.md` is
checked, and widened if its line on broadcasts doesn't cover it.

## Three pull requests

Each works by itself.

- **The menu.** One box that works like "+ Filter", with today's
  conditions. The storyboard pictures all of it on a phone.
- **Conditions from the lists' filters.** The lists work out who meets a
  condition. Broadcasts gain the conditions about the reader's MP, and
  mailings and campaign's letters gain the other levels.
- **One set of politician fields.** Nothing staff would notice. The three
  lists of fields, their labels and the code that fills them in become
  one.

## To settle

- **Q4. Party and Nation as conditions.** From the start, or when a
  letter needs them? I'd wait.

# Standard fields and conditions for supporters and politicians

Staff write three kinds of letter in one editor. Each kind has its own
fields, which are filled in for each reader, such as "First name". Each
has its own conditions, which say who a part of the letter is for, such as
"Only those who signed". The supporters and politicians lists have filters
that ask the same questions, and those are built separately again.

This plan makes the letters' conditions and the lists' filters one thing,
and gives the conditions menu the lists' look. It starts once #525 (staff
make a campaign) has merged. Nothing in it needs a migration.

## What staff will notice

| Letter                                          | Fields, which stay as they are                                           | A part can be for, today                                              | New                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------- | --------------------------------------------------------- |
| Broadcast, to supporters                        | the reader's name, their MP's name and constituency, Link to write to MP | those who have an MP, wrote in a campaign, or registered for an event | a part can also depend on where their MP stands on an ask |
| Mailing, to politicians                         | the politician's salutation, name, constituency, party and house         | those who gave one answer to an ask, such as Signed                   | a part can be for any level of an ask, shown below        |
| Campaign's letter, from a supporter to their MP | the MP's salutation, name and constituency, and the sender's name        | MPs who gave one answer to an ask                                     | a part can be for any level of an ask                     |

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
asked.

**The menu becomes one box.** "+ Only those who…" and "Everyone except…"
each open a box that works like "+ Filter" on a list. It has a row for
each group, such as "registered for" or an ask, and pressing a row opens
its choices under it, indented as above.

Today the menu is two boxes side by side, too wide for a phone. Two
things go wrong there:

- In Chrome, when the button is at the bottom of the screen, the menu
  opens below the screen, out of sight. It's too wide to fit above the
  button either, so the browser leaves it where it is. Firefox keeps it
  on screen.
- On a campaign's letter, the counts are cut off at the right, and
  opening an ask pushes the menu off the screen. The counts are cut off
  on a desktop too.

## How it works

**A condition takes its choices and its words from a filter.** "Signed
ControlAI's letter" is the politicians list's Ask filter, set to that
letter, with Signed chosen. "Registered for the London protest" is the
supporters list's Event filter, set to that event. So the two can't offer
different choices, as they do today: the supporters list offers the
campaigns in the code, and a broadcast's conditions the campaigns in the
database, so a campaign staff make with #525 shows in one and not the
other.

**Who registered for what, and who wrote in what, is written once.** It's
one piece of SQL for each. The list's filter uses it to find people, and a
letter uses it to find what each reader has done. Today the list and the
letters each have their own copy. Where a politician stands on each ask is
written once in the same way.

I tested this on made-up data, with 20,000 supporters and 300 events.
Finding what every reader registered for took 80 ms, as it does today,
and the list's filter built on the same piece ran in 1 ms, as it does
today. The other way to share the code is to ask the list's filter about
each reader and each event in turn. That took over 30 seconds, so it's
ruled out.

**Only some filters are conditions.** They're the conditions letters have
today, and the Ask filter's other levels.

**A politician's fields are written once.** Each letter offers the ones
it offers today. Today each has its own list of them, its own labels and
its own code to fill them in.

## Except

"Everyone except…" means every reader the choice doesn't find, as it does
today. So Except with Signed is everyone who declined, gave another reply,
hasn't replied or was never asked.

A broadcast has one special rule. Some readers have no MP we know of, and
a condition about the reader's MP never takes them in, with Only or with
Except. So "Everyone except those whose MP signed" goes to readers whose
MP hasn't signed, and its box says so: "Only for those whose MP hasn't
signed…". Without the rule the part would go to readers with no MP, and
the site refuses to schedule an MP's name where they'd see it. Readers
with no MP are reached with "Except those who have an MP", as now.

## What's saved

Nothing that's saved today changes.

- **Conditions** keep their names, such as `frontier-ai-letter:signed`
  and `wrote:pause-treaty`. The new levels get names beside them:
  `frontier-ai-letter:replied`, `:invited`, `:asked` and `:never`.
- **Fields** keep their names (`docs/domain-concepts.md`, "A field's name
  says whose it is").
- **Who meets a condition** isn't saved. It's worked out when the editor
  opens and when copies are made. As now, a copy keeps what its reader
  met when it was made.

## Personal data

A broadcast part about the reader's MP uses the MP's public record, and
the link from a supporter's postcode to their MP, which broadcasts already
use for the MP's name. When it's built, `docs/data-protection.md` is
checked, and widened if its line on broadcasts doesn't cover it.

## Three pull requests

Each works by itself.

- **The menu.** One box that works like "+ Filter", with today's
  conditions. The storyboard pictures all of it on a phone.
- **Conditions and filters as one.** Broadcasts gain the conditions about
  the reader's MP, and mailings and campaign's letters gain the other
  levels.
- **One set of politician fields.** Nothing staff would notice.

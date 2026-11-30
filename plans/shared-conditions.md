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

- **A broadcast**, to supporters. Today it has fields for the reader's
  name and for their MP's name and constituency. A part can be for those
  who have an MP, wrote in a campaign, or registered for an event. After,
  a part can also depend on where their MP stands on an ask.
- **A mailing**, to politicians. Today it has fields for the politician's
  salutation, name, constituency, party and house. A part can be for
  those who gave one answer to an ask, such as Signed. After, a part can
  be for any level of the politicians list's Ask filter.
- **A campaign's letter**, from a supporter to their MP. Today it has
  fields for the MP's salutation, name and constituency, and for the
  sender's name. Its parts are a mailing's. After, its parts can be for
  any level, as a mailing's can. A part can also be for senders who
  registered for an event, or wrote in a campaign, as below.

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

## The sender of a campaign's letter

A campaign's letter can have a part for senders who registered for an
event. For example, a paragraph says "I'll be in Parliament for the lobby
day on 12 March, could we meet?", only for those registered for the lobby
day.

Staff email the lobby day's guests, with a broadcast's "Link to write to
MP".

- A guest who follows their link starts from the letter with that
  paragraph.
- Anyone who goes to the campaign's page by themselves starts from the
  letter without it.

Either way they can change the letter before it goes.

The site never goes by the email address someone types into the form.
Anyone can type someone else's, and the letter would then tell them what
that person had registered for. A supporter's link is theirs alone. It
already finds them, to open the form with their name and postcode, and it
would say which of the letter's parts are theirs in the same way.

Two things follow.

- Someone who comes by themselves counts as having done none of it. So a
  part marked "Everyone except those who registered…" goes to them too,
  registered or not.
- A guest who forwards their email lets whoever follows the link see the
  paragraph, and so learn they're registered. Today that person already
  gets the guest's name and postcode.

A part can be for senders who wrote in a campaign in the same way.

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

A part for senders who registered for an event is a new use of what we
hold. An event someone registered for shapes the letter they send their
MP, which they read and can change first. `docs/data-protection.md` and
the privacy policy say so before it's built.

## Four pull requests

Each works by itself.

- **The menu.** One box that works like "+ Filter", with today's
  conditions. The storyboard pictures all of it on a phone.
- **Conditions from the lists' filters.** The lists work out who meets a
  condition. Broadcasts gain the conditions about the reader's MP, and
  mailings and campaign's letters gain the other levels.
- **The sender of a campaign's letter.** Parts for senders who registered
  for an event or wrote in a campaign, for those who come by their link.
- **One set of politician fields.** Nothing staff would notice. The three
  lists of fields, their labels and the code that fills them in become
  one.

## To settle

- **Q4. Party and Nation as conditions.** From the start, or when a
  letter needs them? I'd wait.

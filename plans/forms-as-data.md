# A new form without touching the database

Each form on the site, such as the march sign-up or Email your MP, is
written down by name in the database, in lists in the code and in lists
of words. Adding the April 2027 march's sign-up took its name in 12 files
and a migration, about an hour, though the form was a copy of November's.

This plan makes a form one entry in one file, and needs no migration for
a new one. Nobody using the site sees a difference.

|                  | Adding a form today                                                                                                                | After                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| The database     | A migration adds the form to the list the database allows. If the form takes a phone number, it also replaces every consent rule, about 190 lines, to change two | Nothing                                           |
| The form's name  | Typed into three lists in the code                                                                                                 | One entry in one file                             |
| The form's words | Typed into five lists of words. One left out shows as a blank on the page, and no check notices                                    | The same entry. One left out fails the type check |

## The forms today

A form entry is one person filling in one form once: their name, their
email or phone number or both, and whether they ticked the box to hear
from us. From the entries, the database works out who is a yes to PauseAI
UK Updates, our newsletter, by email and by text.

| Form                            | Its box                                                | What an entry is a yes to                                 |
| ------------------------------- | ------------------------------------------------------ | --------------------------------------------------------- |
| Email your MP                   | "Keep me in the loop about future campaigns by email." | Ticked: Updates by email                                  |
| A march's sign-up               | "…by email, text and phone."                           | Ticked: Updates by email, and by text if they gave a number |
| Paper sign-up, imported by staff | None. Signing is the yes, so it's saved as ticked      | Updates by email, and by text if they gave a number       |
| WhatsApp waiting room           | None. Joining is the yes, so it's saved as ticked      | Updates by text, and by email if they gave one            |

Where there's a box and it's left unticked, staff see "Left the box
unticked on the march sign-up" on the supporter's page.

Three things work differently:

- **The WhatsApp community upload**, a file of members that staff import,
  is a yes to Updates by text, unless they have ever stopped our texts.
- **pauseai.info's old letter form** had no box before 23 September 2026.
  A letter from before then is a yes to Updates by email.
- **A phone number on a march's sign-up** is also a yes to texts about
  events, ticked or not, as the field says "For text updates about
  events". November 2026's asked for the number for that day alone, so
  it's left out.

## The change

**The database reads what the entry holds, not which form it was.** Its
rule for a box becomes one sentence:

> A ticked box is a yes to Updates by email, to the email the entry
> holds, and by text, to the number it holds. An unticked box is "left
> unticked" for each.

The four forms in the table already follow that sentence. Today's rules
name forms only to leave out Email your MP and the old letter form for
texts, and neither takes a phone number, so there's nothing to leave out.
The database also stops keeping a list of the forms it allows.

The three things that work differently stay as they are, written by name.
Each is a decision already made about one form, and no new form adds to
them. A new march's sign-up gets the marches' rule by its name,
`march-2027-10` say, as April's did.

**An entry can say it wasn't asked.** Today an entry is saved as ticked
or unticked, and nothing else. A form with no box is saved as ticked, as
the paper sign-up and the waiting room are, where filling it in is the
yes. That leaves no way to keep a form with no box where filling it in
isn't a yes. PauseCon's sign-up, as drafted, is one: it takes an email
and a mobile number, to reach people on the day, and asks nothing about
hearing from us.

| Saved as         | What it's a yes to                                              | PauseCon's sign-up                          |
| ---------------- | --------------------------------------------------------------- | ------------------------------------------- |
| Ticked           | Updates by email and text                                       | Wrong: they never agreed                    |
| Unticked         | Nothing. Staff see "Left the box unticked on…"                  | Wrong: there was no box                     |
| Not asked, new   | Nothing, and no line about a box on any page                    | Right                                       |

The entry's tick may be left empty, which means not asked. The consent
rules already give no answer for an empty tick.

All of this is one migration, which adds no table and no column.

**Each form is one entry in one file**, `lib/supporters/forms.ts`: its
name and every phrase that mentions it. This is April's march, with the
words it has today:

```ts
"march-2027-04": {
  // Staff: the supporters list, the dashboard's chart, a supporter's history.
  name: "April 2027 march sign-up",
  // Staff, beside a yes on a supporter's page: "Agreed on the march sign-up, 16 Oct 2026".
  from: "the march sign-up",
  // Staff, at the top of a supporter's page.
  firstCame: "first came by signing up for the march",
  // The person, on the contact preferences page: "Why: you agreed when you signed up for…".
  when: "when you signed up for the March Against AI Extinction",
  // The person, in the email to someone who ticked the box but has stopped our bulk email.
  where: "the March Against AI Extinction sign-up",
},
```

The lists in the code and the lists of words are made from this file, so
nothing else names a form.

## What I tested

The risk is that the one-sentence rule gives someone a yes they don't
have today. I made a database with an entry for every case: each form,
ticked and unticked, with an email, a number or both, before and after 23
September 2026. Every answer is the same under today's rules and the new
one, except for an Email your MP or old letter form entry that holds a
phone number. Neither form asks for one and no code saves one. The
migration checks, and stops without changing anything if it finds one.

An entry saved as not asked, with an email and a number, got no answer
of any kind.

## Open questions

Each can be answered by its ID. The plan above assumes the recommended
answer.

**Q5. What a tick covers.** The one rule says a tick covers the number an
entry holds as well as its email. That's wrong for a form that takes a
mobile for something else, "to reach you on the day" say, beside a box
that says "by email". PauseCon's sign-up is one step from that: it takes
a mobile for the day, and has no box yet.

- O1, recommended. Keep the one rule, with a rule for whoever writes a
  form: a box on a form that takes a number says email and text, as the
  march's does. A form that needs otherwise is the exception that takes
  a migration.
- O2. Each form says what its tick covers. The database then has to be
  told for each form that differs, by a migration as today, or by a new
  column on the entry.

**Q6. Old entries with a number.** The rule is safe only if no Email your
MP or old letter form entry holds a phone number. The code says none
does, and the migration stops if one does. A count on production, read
only, would say for certain before anything is built. Shall I run it?

**Q7. A form for each march.** Each march's sign-up is a form of its own,
so staff can tell November's sign-ups from April's.

- O3, recommended. Leave it so. With this plan a new march is one entry
  in the file.
- O4. One march form, with the march worked out from the Luma event the
  entry registered for. Nothing names a march then, but every entry kept
  so far would be renamed, and November's rule about phone numbers would
  need another way to pick November's out.

## What this doesn't do

- **A box that means something else**, such as events only, or a form
  with two boxes, still takes a migration. That's a new decision about
  consent, and those stay in the database, the one place the lists,
  filters and broadcasts ask whether we may contact someone.
- **A form's page** is still written by hand: its fields, its checks and
  its spam protection.

The docs change to match (`docs/domain-concepts.md`, "Form entries"), and
`investments/a-new-march-in-one-place.md` is cut down to what's left of
it. No new personal data is kept, so `docs/data-protection.md` and the
privacy policy stay as they are.

# A table of forms

Adding the April 2027 march's sign-up took its name in 12 files and a
migration, about an hour, though the form was a copy of November's. More
forms are coming, and they'll differ from one another.

This plan gives the database a small table of forms, one row for each,
saying what a yes on that form means. The rules that work out consent
read the table, and name no form.

| Adding a form   | Today                                                                                                                              | After                                              |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| In the database | A migration that adds the form's name to a list and, if the form takes a phone number, rewrites every consent rule, about 190 lines | A migration of one line, which adds the form's row |
| In the code     | The form's name in three lists                                                                                                     | One entry in one file                              |
| Its words       | Five phrases in five lists. One left out shows as a blank on the page, and no check notices                                        | The same entry. One left out fails the type check  |

## How a form gives consent today

A form entry is one person filling in one form once. It keeps their name,
their email or phone number or both, and one answer: whether they said
yes to PauseAI UK Updates, our newsletter.

Each form's code decides what makes a yes, and that stays as it is. On
Email your MP and the marches' sign-ups it's a box they tick. The paper
sign-up and the WhatsApp waiting room have no box, and signing up is the
yes. A box left unticked is a no, and staff see "Left the box unticked on
the march sign-up" on the supporter's page.

What a yes then means is written in the database's consent rules, form by
form, by name: whether it covers texts as well as email, and anything else
the form does. This plan moves that into a table.

## The table of forms

One row is one form, and says three things about it. These are the rows
it starts with. They say what the rules say today:

| Form                               | A yes covers Updates by | Staff see a yes as                     | A phone number alone is a yes to |
| ---------------------------------- | ----------------------- | -------------------------------------- | -------------------------------- |
| Email your MP                      | email                   | "Agreed on…"                           |                                  |
| November 2026 march sign-up        | email and text          | "Agreed on…"                           |                                  |
| April 2027 march sign-up           | email and text          | "Agreed on…"                           | texts about events               |
| Paper sign-up                      | email and text          | "Signed up on a paper form"            |                                  |
| WhatsApp waiting room              | email and text          | "Agreed on…"                           |                                  |
| WhatsApp community upload          | text                    | "In our WhatsApp community"            |                                  |
| pauseai.info letter                | email                   | "Agreed on…"                           |                                  |
| pauseai.info letter before its box | email                   | "Wrote … before it asked about emails" |                                  |

The WhatsApp upload's row says one thing more: any stop of our texts
beats its yes, however old the stop, as an upload doesn't say when someone
joined.

Three things to notice in the rows:

- **The last column is April's march.** Its phone field says "For text
  updates about events", so a number is a yes to event texts whatever the
  box says. That's a yes to a different list, Updates + Luma. Today it's a
  rule that names the marches.
- **The old letter form becomes two forms.** It had no box before 23
  September 2026, and a letter from before then counts as a yes. Today
  that's a rule with the date in it. The letters from before then become
  a form of their own, where writing is the yes, as signing is on the
  paper sign-up.
- **A form that asks nothing about hearing from us** gets a row whose yes
  covers nothing. Its entries then give no consent, and no line about a
  box appears on anyone's page.

What isn't stored is who we may contact. That's still worked out each
time, from the entries and these rows.

## Adding a form afterwards

The next march's sign-up would be this migration, and nothing else in the
database:

```sql
INSERT INTO forms (form, yes_email, yes_text, yes_reason, number_gives_event_texts)
VALUES ('march-2027-10', true, true, 'asked', true);
```

A form that means something different is the same line with different
values. A yes that covers email alone, on a form that takes a number, is
one.

In the code, one file lists the forms (`lib/supporters/forms.ts`). A
form's entry there is its name and every phrase that mentions it. This is
April's march, with the words it has today:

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
  // The person, in the email to someone who said yes but has stopped our bulk email.
  where: "the March Against AI Extinction sign-up",
},
```

The three lists in the code and the five lists of words are made from
that file.

So a form is in two places: its row in the database, for what a yes
means, and its entry in the code, for its words. A test fails if a form
is in one and not the other.

## What the one migration does

- Makes the table, with the eight rows above.
- Moves the old letters from before 23 September 2026 to their own form.
- Has the database check an entry's form against the table, in place of
  the list it keeps today.
- Lets any form's entry have a phone number and no email. Today only the
  two WhatsApp forms may, by name.
- Rewrites the consent rules to read the table.

## What people see

Staff and supporters see the same answers as today, with one difference.
The letters from before the box show under their own form's name. That
name is new words, which I'll draft for you to approve.

## What I checked

On a test database, with the table and the new rules:

- **The answers are the same.** I made an entry for every case the forms
  allow: each form, a yes and a no, with an email, a number or both,
  before and after 23 September 2026, and a WhatsApp member who had
  stopped our texts. Every consent answer is the same under today's rules
  and under the table.
- **It's as fast.** With five times production's entries, counting who's
  on Updates by email takes about 10 milliseconds either way.
- **A form that asks nothing** gave no consent answers, for a yes or a no.
- **An entry for a form with no row** is refused.

## What this leaves alone

- **A form's page** is still written by hand: its fields, its checks and
  its spam protection.
- **Something a row can't say**, such as a form with two boxes, would
  mean a new column in the table.
- **The two WhatsApp forms are named in three other places** in the
  database, for things that aren't consent. One is not taking someone's
  name from their WhatsApp profile when we have a better one.
- **Personal data.** Nothing new is kept, so `docs/data-protection.md`
  and the privacy policy stay as they are.

`docs/domain-concepts.md`, "Form entries", changes to match, and
`investments/a-new-march-in-one-place.md` is cut down to what's left of
it.

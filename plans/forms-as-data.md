# A new form without touching the database

Adding the April 2027 march's sign-up took its name in 12 files and a
migration, about an hour, though the form was a copy of November's. More
forms are coming.

After this plan, a new form is one entry in one file, with no migration.
Nobody using the site sees a difference.

| Adding a form   | Today                                                                                                                              | After                                             |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| In the database | A migration, to allow the form's name. If the form takes a phone number, the migration also rewrites every consent rule, about 190 lines | Nothing                                           |
| In the code     | The form's name in three lists                                                                                                     | One entry in one file                             |
| Its words       | Five phrases in five lists. One left out shows as a blank on the page, and no check notices                                        | The same entry. One left out fails the type check |

## How a form gives consent today

A form entry is one person filling in one form once. It keeps their name,
their email or phone number or both, and one answer: whether they said
yes to PauseAI UK Updates, our newsletter.

Each form decides what a yes is:

| Form                              | What makes a yes                                                        |
| --------------------------------- | ----------------------------------------------------------------------- |
| Email your MP                     | Ticking its box, "Keep me in the loop about future campaigns by email." |
| A march's sign-up                 | Ticking its box, "…by email, text and phone."                           |
| Paper sign-up, which staff import | Signing the paper form. It has no box                                   |
| WhatsApp waiting room             | Joining the community. It has no box                                    |

On all four, a yes covers Updates by email, to the email they gave, and
by text, to the number they gave. Email your MP takes no number, so its
yes is by email alone.

A box left unticked is a no, and nothing else is. Staff see "Left the box
unticked on the march sign-up" on the supporter's page.

The yes is only about Updates. A march's sign-up also registers the
person on Luma, whatever the box says. So someone who leaves the box
unticked is on the Updates + Luma list, and not on Updates.

Three older decisions work differently, each about one form:

- **The WhatsApp community upload**, a file of members that staff import,
  is a yes to Updates by text, unless they have ever stopped our texts.
- **pauseai.info's old letter form** had no box before 23 September 2026.
  A letter from before then is a yes to Updates by email.
- **A phone number on a march's sign-up** is a yes to texts about events
  too, whatever the box says, as the field says "For text updates about
  events". November 2026's asked for the number for that day alone, so
  it's left out.

## What changes

### 1. One rule for what a yes covers

Today the database's consent rules name forms. They say that a yes covers
texts on the paper sign-up, the waiting room and the marches. So a new
form that takes a phone number means rewriting the rules.

The rules will say it once, for every form:

> A yes covers Updates by email, to the email the entry holds, and by
> text, to the number it holds.

The four forms above already work that way, so nobody's answer changes.
Whoever writes a new form that takes a phone number words it so that a
yes covers texts too, as the march's box does.

The database also stops keeping its own list of the forms it allows.

The three older decisions stay as they are, written by name, and no new
form adds to them. A new march gets the marches' rule by being named as
they are, `march-2027-10` say. Each march keeps a form of its own, so one
march's sign-up can differ from another's.

### 2. An entry can say "not asked"

Today an entry's answer is yes or no. A form that asks nothing about
hearing from us, and whose sign-up isn't a yes either, has no right
answer. A sign-up for one event could be such a form.

| Saved as       | What it gives                                  | For a form like that     |
| -------------- | ---------------------------------------------- | ------------------------ |
| Yes            | Updates by email and text                      | Wrong: they never agreed |
| No             | Nothing. Staff see "Left the box unticked on…" | Wrong: there was no box  |
| Not asked, new | Nothing, and no line about a box on any page   | Right                    |

So the answer may be left empty, which means not asked. The consent rules
already give nothing for an empty answer.

Changes 1 and 2 are one migration. It adds no table and no column.

### 3. One entry for each form in the code

One file, `lib/supporters/forms.ts`, lists the forms. A form's entry is
its name and every phrase that mentions it. This is April's march, with
the words it has today:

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
this file, so nothing else names a form.

## What I checked

The risk is that the one rule gives someone a yes they don't have today.

- **On a test database**, with an entry for every case: each form, a yes
  and a no, with an email, a number or both, before and after 23
  September 2026. Every answer is the same under today's rules and the
  one rule, except for an Email your MP or old letter form entry that
  holds a phone number.
- **On production**, no entry of either form holds a phone number.
  Neither form asks for one. The migration checks all the same, and
  stops without changing anything if it finds one.
- **Not asked**: an entry saved that way, with an email and a number,
  got no answer of any kind.

## What this leaves alone

- **A yes that means something else**, such as events only, or a form
  with two boxes, still takes a migration. That's a new decision about
  consent, and those stay in the database, the one place the lists,
  filters and broadcasts ask whether we may contact someone.
- **A form's page** is still written by hand: its fields, its checks and
  its spam protection.
- **Personal data.** Nothing new is kept, so `docs/data-protection.md`
  and the privacy policy stay as they are.

`docs/domain-concepts.md`, "Form entries", changes to match, and
`investments/a-new-march-in-one-place.md` is cut down to what's left of
it.

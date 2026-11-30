# Adding a form without a migration

Each form on the site keeps what people fill in as a row of
`form_entries`, and the `form` column says which form it was. The
database turns those rows into consents: who we may email or text, about
what, and why. It does that in one view, `consent_answers`, which names
the forms one by one. So a new form today needs a migration, plus its
name in two lists of TypeScript and its words in five places across three
files. When one of those words is missing, the page shows nothing and no
check catches it.

This plan changes things once, so that a new form whose box means the
usual thing is one line in a list and one block of words, and no
migration. The migration it needs changes a view and two checks. It adds
no tables or columns.

## What changes for whoever adds a form

| Adding a form           | Today                                                                                                                                         | New                                                                     |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Its name                | a migration adds it to the `CHECK` on `form_entries.form`, and it goes in `SUPPORTER_SOURCES` and in `EntryForm`                              | one line in the list of forms, which the other lists are made from      |
| What its box means      | written in `consent_answers` by name, in a migration, if it has a phone number field or the box means something new                          | nothing, if a tick means the newsletter on the email and number it took |
| Its words               | five maps in `lib/supporters/copy.ts`, its components' `copy.ts` and `lib/content/email-settings.ts`, each a `Record<string, …>` that can miss it | one block in the forms' copy, which the types make complete             |
| Staff and supporters see | the same as today                                                                                                                            | the same as today                                                       |

Nothing on any page changes. Every answer `consent_answers` gives today it
gives afterwards, for every form already used.

## The rules the view keeps

A form's box gives the usual answers, read from what the entry holds
rather than from which form it was:

- Ticked, with an email address: yes to the newsletter by email.
- Ticked, with a phone number: yes to the newsletter by text.
- Not ticked: "declined", for the email and for the number.
- A march's sign-up with a phone number, for every march after November
  2026's: yes to event texts, as its number field says "For text updates
  about events". This stays a rule on the name `march-…`, so a new march
  gets it by being named for its month.

Three of the forms already used work differently. Their exceptions stay in
the view by name, and nothing new will be added to them:

- **Paper sign-ups** read as "signed up" rather than "asked".
- **The WhatsApp community upload** has its own rule: yes to texts unless
  they've opted out, and never "declined".
- **pauseai.info's old letter form** had no box before 23 September 2026,
  and an entry from before then counts as yes, as "wrote".
  `docs/domain-concepts.md` says it counts as no, which is wrong, and this
  branch corrects it.

Today the phone-number rules list paper sign-ups, the waiting room and the
marches by name. The other forms either take no number (Email your MP, the
old letter form) or are the WhatsApp upload, so reading "has a number"
instead gives the same answers. A test makes sure of it: it fills in an
entry of each form, ticked and not, with and without a number, and checks
the view gives the same rows before the migration and after.

## The two checks

- The `CHECK` that lists every form's name goes. The list of forms in
  TypeScript is what the code writes from, and `addFormEntry` takes only a
  name from it. `netlify/database/check-constraints.test.ts` no longer
  needs `form_entries.form` among the columns it can't check.
- The `CHECK` that every entry has an email unless it's one of the two
  WhatsApp forms becomes: every entry has an email or a number. A form
  that takes neither can't link its entry to anyone.

## In the code

- **The list of forms** (`lib/supporters/forms.ts`): each form's name,
  such as `march-2027-04`. `SUPPORTER_SOURCES`, `EntryForm`,
  `MARCH_SOURCES` and `WHATSAPP_SOURCES` are made from it.
- **The forms' words** (`formsCopy`, in the same folder's `copy.ts`): for
  each form, its name for staff ("April 2027 march sign-up"), how staff
  see an answer from it ("the march sign-up"), how a supporter first came
  ("first came by signing up for the march"), and where the person did it,
  as the contact preferences page tells them ("when you signed up for the
  March Against AI Extinction"). The note to someone with no bulk email
  who ticked a box says where they ticked it, so a form with a box that
  takes an email also has those words. The staff pages and the contact
  preferences page read these rather than keeping their own.
- **`docs/domain-concepts.md`**, "Form entries": "A new form needs"
  becomes the two steps above, with what a box means and the three
  exceptions.

The box's own wording stays where it is, in each form's content file, and
what someone ticked is still its wording in git on the day of the entry.

## A form whose box means something else

A box that means only events, say, or a form with two boxes, doesn't fit
the usual rule. That form still needs a migration, or a column for what
its boxes mean. Neither is in this plan.

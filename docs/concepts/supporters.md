# Supporters

Who a supporter is, where what we know of them comes from, and how the
forms they fill in are kept. Whether we may contact them is in
`docs/concepts/consent.md`, and what personal data we hold, and why, is in
`docs/data-protection.md`.

## Supporters

A supporter is one person we know of, one row of `supporters`.
`supporter_links` ties the supporter to each record about them in a
source: a Luma user (`luma_user_id`), a form entry (`form_entry_id`) or a
CiviCRM contact (`civicrm_contact_id`). The supporter holds no name,
email, phone or place of its own. Those come from the linked records,
newest first. A WhatsApp profile name is theirs only when no other record
gives one.

**Matching.** Records are matched by trimmed, lowercased email and nothing
more, so `jane+luma@` and `jane@` are two people. A form entry with no
email is matched by its number: to a supporter who gave the number
anywhere, or else to a new one, known by the number alone.

Then supporters who gave the same phone number are made one person, whatever
their emails (`lib/supporters/records.server.ts`). The old page of the one
that went redirects to the other's.

**The list can be an hour behind.** Working out every supporter's counts, tags
and place takes too long to do for each view, so the list reads a kept copy
(`supporters_list_all`), made again at the end of each import and after an
erasure. Anyone added since shows too. A supporter's own page is always as
they are now.

Staff write notes on a supporter, as on a politician (`notes`,
`lib/notes/`), and the audit log says who added, edited or deleted which
note, never what it said. Each download of a list of supporters, or of
their blocked addresses, is an audit log entry.

Where they come from:

- **Luma.** The import (`lib/events/luma-import.server.ts`) copies our
  calendar's events, their guests and hosts, and the calendar's contacts.
  Luma's own IDs are the keys, and only the import writes these tables. The
  public events pages read Luma live.

  The import also tags an upcoming event on Luma that has no tags, by what
  its name, city and region clearly say (`lib/events/tags.ts`). Where they
  don't, whoever deals with events is asked, once. On March to Freeze
  AI's calendar it never gives the tag "Marches", which staff give a march
  once it's ready to be seen.

- **Our forms.** Each form entry is a record ("Form entries", below). Its
  source in the union views is its form, so staff see which form it was. A
  letter is activity of the entry that sent it.
- **CiviCRM.** Global's UK chapter contacts, pulled hourly
  (`docs/concepts/consent.md`, "CiviCRM"), are the members: a member is a
  contact the latest complete pull returns. Staff see the source as "Member".
  CiviCRM returns the UK members whom we may hold: those who joined before
  July 2026, and those who shared their details with PauseAI UK. The join form
  asks that as a question of its own. From 30 June to 4 October 2026 it ticked
  the share box for everyone with its required privacy checkbox, so someone
  who joined then counts only if they also ticked "Keep me informed" or chose
  to volunteer or lead.

**Where they are.** The `supporter_place` view gives each supporter's
best-known place, with its coordinates and country. It's the first of these
they have:

1. their newest postcode;
2. the newest city they gave themselves (never Luma's, whose cities are its
   events'), or that an upload's file gave for them, as a local WhatsApp
   group's does, or that they picked from the list of the world's cities
   on a form;
3. the newest event they registered for that isn't a big day or online.

A UK supporter's postcode and town are looked up at postcodes.io
(`lib/supporters/places.server.ts`). Their MP is the one for their postcode's
constituency. A postcode's first half alone ("SE15") says roughly where
someone is but not their constituency, so it gives no MP.

An organisation outside the UK has its country's postal codes as a list, which
a monthly job loads (`lib/jobs/postal-codes-import.server.ts`). A form can
refuse a code that isn't in it, as the March to Freeze AI's does. A town is
found in the list only when it was given with its region, as "Austin, TX".

The world's cities are a list too, in the repo (`lib/supporters/cities.ts`).
Someone outside the US and the UK picks theirs from it on the March to Freeze
AI's form. The city is kept by its id, which tells Paris in France from Paris
in Texas.

The supporters list's Near filter finds a postcode or UK town for PauseAI UK,
and a ZIP code or any city in the world for March to Freeze AI. Its chip says
which place it found, so staff can see which Vancouver it took, and type
"Vancouver, WA" for the other.

**Erasure.** When someone asks to be forgotten, staff erase the supporter
from their page (`lib/erasure/erase.server.ts`), under the request's reference.
For each source, what that source holds goes: a form entry, with its
letter and everything kept of it; a Luma user, with their registrations
and contact; a member's record; and every one-off email with their address
on it. A letter's row in the send log keeps only that a letter went to
that MP, and its mail in the letters inbox is moved to Trash.

What stays is what exists to stop us mailing the address: `email_problems`,
`email_blocks` and `opt_outs`. Some IDs are kept too, and hashes of their
emails and numbers, so that the imports, a WhatsApp group's upload and a bulk
upload don't bring back what was erased.

A paper sign-up or a form still takes an erased person's email, and a new Luma
account later is a new supporter. The audit log entry carries the supporter's
ID and the reference, never a name or address.

An erasure doesn't reach these from here, and has to go to each by hand
(`docs/data-protection.md`):

- Luma's own records;
- the copies of letters and replies in the policy team's Gmail inbox;
- letters sent through pauseai.info's form, in Airtable ("Web form emails");
- Global's own copy of a member, in CiviCRM.

Every table that holds something of a supporter has an entry in erasure's
register (`lib/erasure/personal-tables.ts`): what it holds, how their rows
are found, and whether they're deleted, blanked or kept. What is theirs,
their addresses, numbers and records, is worked out once, from their links
and from what their records hold (`theirs()` in
`lib/erasure/theirs.server.ts`), and every step of the erasure goes by it.

A new source is a table of its own, a column and a widened `CHECK` on
`supporter_links`, its three views and its arms of the union views, a
badge, and its part of erasure: its tables' entries in the register.

## Form entries

A form entry is one person filling in one of our forms once (`form_entries`).
It holds what they gave, as they gave it, with their phone number in
international format ("Phone numbers", below), whether they said yes to
hearing from us (`contact_consent`), where they came from (`utm_source`) and
when. `form` says which form,
one of `FORMS` in `lib/supporters/forms.ts`: Email your MP, each march's
sign-up, a conference's sign-up (`docs/concepts/events.md`, "Conferences"),
each open letter ("Open letters", below),
each kind of upload ("Paper sign-ups", "WhatsApp groups" and "Bulk uploads",
below), the WhatsApp waiting room (`docs/concepts/broadcasts.md`, "The waiting
room") and pauseai.info's old letter form. That form's letters from before it
had a consent box, 23 September 2026, are a form of their own
(`web-form-before-box`).

The March to Freeze AI's form, on its own site and on PauseAI UK's page for the
march, asks where someone will march, and their choice decides whose sign-up it
is and which form it's kept as, whichever page it's made on (`FREEZE_SIGNUPS` in
`lib/events/freeze-signups.ts`).

| They choose                          | Kept by            | As                       |
| ------------------------------------ | ------------------ | ------------------------ |
| London                               | PauseAI UK         | that march's own sign-up |
| San Francisco, or another US city    | March to Freeze AI | one form for them all    |
| Oslo                                 | March to Freeze AI | the same one form        |
| Somewhere else, in the US            | March to Freeze AI | `march-interest`         |
| Somewhere else, in the UK            | PauseAI UK         | `march-interest`         |
| Somewhere else, in any other country | March to Freeze AI | `march-interest-city`    |

- **Oslo's** asks what the US ones do but a ZIP code, and a line by its button
  says signing up is for March to Freeze AI's emails.
- **`march-interest`** is for someone who wants to be told of a march near
  them. It asks what that organisation's march sign-up asks, and a yes on it
  means the same.
- **`march-interest-city`** asks for their city, picked from the list of the
  world's cities ("Where they are", above), and no phone number or postal
  code. It has no box. It's a sign-up for March to Freeze AI's updates, as the
  line by its button says, so giving an email is the yes.

Neither `march-interest` nor `march-interest-city` counts as signing up for a march (`march` in the form's
entry in `FORMS`). On the staff pages their people are tagged "Wants a march
nearby", which Activities filters by, and they're a part of their own in the
dashboard's chart of new supporters.

An entry has an email, a number or both. One with no email is linked to
its supporter by its number: a WhatsApp member's, and one let in from the
waiting room who gave no email. What only some forms make hangs off the
entry, one to one. A letter's sender, for one, is the entry its
`letters_from_supporters` row points at.

Each form's code decides what makes an entry a yes. On Email your MP and a
march's sign-up it's a box, and a box left unticked is a no. A paper
sign-up, the waiting room and an upload of the WhatsApp community have no
box: signing up is the yes. So was writing a letter on pauseai.info's form
before it had a box.

What a yes then means is the form's row of `forms`, which the consent rules
read (`docs/concepts/consent.md`, "Whether we'd contact someone"), so they
name no form. It says:

- whether a yes covers Updates by email, and by text;
- whether giving a number is a yes to texts about events, as on a form that
  asks for it "for text updates about events";
- whether giving an email is a yes to the newsletter, whatever the box said.
  It is on March to Freeze AI's march sign-up, as in the US anyone who gives
  an email can be emailed until they unsubscribe, and its box is for texts;
- whether an opt-out always beats its yes, however old the opt-out. It does
  for uploads of the WhatsApp community and bulk uploads, as they aren't
  dated when their people said yes.

A form whose questions change, so that a yes means something else, becomes
a new form, and its old entries keep what they meant. Marches that ask the
same, as the March to Freeze AI's US ones do, share one, and the Luma event an
entry registers for says which march it was.

A new form needs:

- a row of `forms`, added by a migration;
- an entry in `FORMS` (`lib/supporters/forms.ts`): its name for staff and
  every phrase that mentions it, which the lists of forms and of their
  words are made from. `netlify/database/check-constraints.test.ts`
  fails while a form is in the table and not the code, or the other way;
- if it makes more than an entry, a child table pointing at `form_entries`,
  as `form_entry_luma` holds what Luma said to a form that registers people
  for an event.

What a form's box said when someone ticked it is its wording in git at the
entry's `created_at`.

A public form that takes an email address must check one of two things:

- that a person is filling it in, with Turnstile, as the letter form has
  (`lib/server/outside-services/turnstile.server.ts`); or
- that the address is theirs, with a link emailed to it that must be clicked
  before the entry counts.

Otherwise a bot can sign up thousands of addresses, and every yes and every
email that follows is false. Only the emailed link stops a person signing up
someone else. A form that emails the address it's given, such as one asking
for a link, needs Turnstile as well, so it can't be used to send our mail to
anyone. A honeypot alone isn't enough: the march sign-up has only that.

**Paper sign-ups** (`paper-signup`) come from a CSV of forms collected while
flyering, which staff import at `/staff/supporters/import-sign-ups`
(`lib/supporters/signup-uploads.server.ts`; the rules of each kind of
upload are `SIGNUP_KIND` in `lib/supporters/signup-csv.ts`). The file
itself isn't kept. Each import is a row of `signup_uploads`, and
`signup_upload_entries` ties each entry to its import, with what the
import did for that person as it did it.

A column whose heading the site doesn't know is ignored, and a row it can't be
sure of is held back, so a doubt in a file is settled before it's imported.

The entry is dated midday on the date collected. That date is also what makes
an import safe to repeat: an email with a paper entry of that date gets no
other. Every entry is a yes, as signing the paper form is joining the mailing
list.

Staff may link one column of yes and blank to one event to come. A yes then
registers the person on Luma, who emails them, unless they're already going.

**WhatsApp groups** (`whatsapp-community`) come from a CSV of the members of
our WhatsApp community, or of one of its local groups, which an admin exports
and staff upload on the same page. Each member is an entry with their
number, their WhatsApp profile name and no email, dated when it was
uploaded. A number already uploaded under the group's name gets no other
entry, so an upload only adds people: nobody is marked as having left a
group.

The members an upload lists joined the community through a group where
each talked to an admin and agreed to be messaged. So an entry is a yes to
the newsletter by text, and to nothing else. It's older than any opt-out,
whenever it was uploaded: a stop of newsletter texts in force always wins.

**Bulk uploads** (`bulk-upload`) come from a CSV of people from anywhere
else who agreed to hear from the organisation, such as March to Freeze AI's
list from pauseai.info. It's read and imported as a file of paper forms
is, but signs nobody up for an event. Its `forms` row is a yes to email
alone, and its file's phone column is ignored, as a number we hold is one
we can text. Its yes never beats an unsubscribe (`stop_always_wins`).
Nobody with "No bulk emails" is emailed how to lift it, as that email is
for someone who has just signed a form.

Each organisation has its own `forms` row for it, and the page offers an
organisation the kinds of upload whose form it has a row for: PauseAI UK
all three, and March to Freeze AI paper forms and the bulk upload.

## Open letters

An open letter to a university is a page where people sign with an email
address the university gave them. PauseAI Cambridge's is at
`/cambridge/open-letter` and PauseAI Oxford's at `/oxford/open-letter`, with
a switch between them at the top of each. Each letter is an entry of `OPEN_LETTERS`
(`lib/content/pauseai-uk/open-letters/`): its words, its colleges, the email
domains whose addresses can sign, and its form, one for each letter.

Filling in the form makes no form entry. It keeps a request
(`open_letter_requests`) and emails the address a link, which works for 7
days. The button on the page it opens makes the form entry, with a row of
`open_letter_signatures` for the college, what they are at the university and
whether their name shows. So nobody is a supporter, nor counted on the page,
until someone with the link has pressed it. Opening the link does nothing by
itself, as some mail systems open every link in an email to check it. The
link goes on working till it runs out, and the nightly tidying then deletes
the request.

The link proves the address, not the name, the college or the role. An
address signs a letter once, however often its links are used. The form's
answer is the same for an address that has signed, as whether someone has
signed is theirs to know.

Everyone who signs is counted. Only those who ticked the box for it are
named, and the page is sent nothing of the others. How many have signed, and
each signature's number, are worked out from the entries each time.

## Phone numbers

Every phone number is kept in international format, `+447700900123`, or not
at all. `phoneNumber()` (`lib/phone.ts`) is the rule, with each country's
own rules from Google's phone number library (`libphonenumber-js`). It
takes what was typed and the organisation's country, and a number typed
with no country code is read as one of that country's. Each way a number
comes in uses the rule:

- a march's form asks the person to fix one it can't read;
- a paper sign-up or WhatsApp upload holds back its row (`bad-phone`);
- the Luma and CiviCRM imports bring the person in without it, and say how
  many on the run's page, as it's theirs to fix.

The database refuses any other: a column of numbers has the type `phone`,
which `tests/checks/phone-columns.test.ts` makes sure of. Code that keeps a
number takes a `PhoneNumber`, so a number as typed doesn't compile.

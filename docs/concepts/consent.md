# Consent

How the site decides whether we may contact someone, how they tell us to
stop, and what we share about that with PauseAI Global. Why each kind of
yes counts in law is in `docs/data-protection.md`, "Who has said yes".

## Whether we'd contact someone

One place decides whether we may contact an email address or a phone
number about each topic by each way, and why. It's a set of views
(`netlify/database/schema.sql`; each rule's reason is a comment beside it
in the newest migration that makes `consent_answers`):

- `consent_answers` has a query for each rule, giving every answer anyone
  gave;
- `consent_stops` has everything that stops every topic by a way;
- `contact_permissions` picks one answer for each address or number, way
  and topic, for everyone at once, so a filter works it out in one pass.
  `email_permissions` and `phone_permissions` are its two channels;
- `contact_permission()` looks one up, with any stop for an address it has
  no answer for.

Everything that asks reads those: the supporter's page and the list's
columns, through `permissionsFor()` in
`lib/supporters/permissions-for.server.ts`; the list's Consent filter; and
who a broadcast goes to. Stops are read through the `contact_unsubscribes`
view. Nothing else reads `opt_outs` to answer it, and
`tests/checks/opt-outs.test.ts` fails if code outside
`lib/supporters/opt-outs.server.ts` and erasure does.

An address or a number does two jobs, kept apart. It says which records
are one person, so every one is kept and shown, whatever its answers. And
it's a way to reach someone, which needs a yes: the answer is for one
consent and one address, so someone who gave Luma one number and the join
form another has an answer for each.

A consent is a topic, what we'd send, by a way (`CONSENTS` in
`lib/supporters/contact-permissions.ts`): email to an address, or a text
(WhatsApp too) or a call to a number. The topics:

- **Newsletter**, PauseAI UK Updates. A yes is any of these:
  - a yes on one of our forms, by each way its form's row says a yes
    covers (`docs/concepts/supporters.md`, "Form entries");
  - being a UK chapter member in CiviCRM, for email, as giving their
    details to the UK chapter is the yes, unless they unsubscribed from
    its `newsletter` list;
  - being a volunteer, by email and text (below).
- **Events**, our Luma calendar: being on it, which registering for an
  event does too, for email. A number given at a Luma registration has the
  answer of the account that gave it, for texts. A number given on a form
  that asks for it "for text updates about events" is a yes for texts (its
  form's `number_gives_event_texts`). November 2026's march sign-up asked
  for a number for the day alone, so its numbers have no yes from that. A
  no to the newsletter is a no to events too.
- **Volunteering**: CiviCRM's `volunteer_updates` list, for email; and a
  member's number, for calls and texts, if they chose to volunteer or lead
  when joining, or joined before 30 June 2026 on the Tally form, which
  didn't ask. Such a number is a yes to newsletter texts too, and
  volunteering chosen on the contact preferences page is a yes to the
  newsletter by the same way, unless they've opted out of it.

Staff never choose topics. They send to a list (`LISTS` in the same file),
and the Consent filter, a broadcast and a supporter's page name only
lists:

| List           | Who's on it                                 |
| -------------- | ------------------------------------------- |
| Updates        | a yes to `newsletter`                       |
| Updates + Luma | a yes to `newsletter`, or a yes to `events` |
| Volunteering   | a yes to `volunteering`                     |

Those are the staff pages' names. To the people themselves, on the contact
preferences page and in an email's unsubscribe page, Updates is "PauseAI UK
Updates".

As a no to the newsletter is a no to events, unsubscribing from PauseAI UK
Updates leaves both Updates lists. It doesn't take anyone off the Luma
calendar. Luma's own emails, which the calendar sends to everyone on it,
are Luma's, not ours: no list controls them, and "Luma messages", on the
contact preferences page and a supporter's page, is only whether they're
on it. An email's unsubscribe link stops the list it went to: PauseAI UK
Updates for either Updates list, never the calendar.

**What takes someone off the Luma calendar.** An address is off the
calendar while it has an open opt-out of events by email, or anything
stops every bulk email to it: "No bulk emails" or "Do not email", whoever
set it (`CALENDAR_STOPS` in `lib/supporters/opt-outs.server.ts`, from
`consent_stops`). A block alone doesn't.

The site takes the address off Luma's list of contacts as a person or staff
records the stop (`offCalendarAfter`). The Luma import's next full pass over
the contacts takes off anyone it still lists, so a flag ticked in CiviCRM
reaches Luma within a few hours. Once we've taken someone off, Luma stops
listing them, which the pass after records as a stop of Luma's own
(`luma-contacts`). A supporter's page gives the reason we took them off, not
Luma's record of it. They stay off after the stop is lifted, as only following
the calendar again puts someone back.

**How an answer is picked.** Each answer is yes or no, with a reason from
a short list, when, and which source said so. It's the first of these:

1. Whatever stops every topic by the way. That's a blocked address
   (`email_blocks`; `docs/concepts/letters.md`, "Email"); CiviCRM's "Do not
   email" and "No bulk emails" for email, "Do not SMS" for texts and "Do not
   phone" for calls, on any contact with the address or number, or of a member
   who gave the number; and our own stop of every text or every call to the
   number (`all`), from Stop everything, WhatsApp's setting or a text it
   refused. An opt-out of every bulk email or all email is the stop "No bulk
   emails" or "Do not email" is. CiviCRM's "No bulk emails" stops nothing once
   the person lifted it on the contact preferences page since we saw it,
   unless CiviCRM refused the lift.
2. The latest thing the person said about the consent, a stop or a yes, a
   stop winning a tie. So a box ticked after an unsubscribe opens it
   again, and a box ticked on the contact preferences page is a yes
   (`chose`). The exception is a yes on a form whose stops always win
   (`docs/concepts/supporters.md`, "Form entries").
3. If they said nothing that counts, why not: a box left unticked, not on
   the calendar, a member who didn't choose to volunteer, gone from the
   chapter.

A consent the address or number has had nothing to do with has no row,
unless it's stopped.

## Opt-outs

An opt-out is a row of `opt_outs` (`lib/supporters/opt-outs.server.ts`):
an address or number stopped a topic by a way, when, and when it opted
back in, if it has. It's keyed by address, not supporter, because an
unsubscribe can arrive before we know whose address it is; the supporter
pages join it to every address a supporter has. An address is opted out of
a topic by a way while it has an open row, one at most for each. A row is
named for what was stopped, the topic and the way (the consents, above),
not for what told us. So an address has one opt-out in force for each,
whoever reported it, and its source says who did.

An open row doesn't always hold. The latest answer wins ("How an answer is
picked", above), so a later yes beats it, such as following our Luma calendar
after unsubscribing from the newsletter.

An opt-out is of one topic by one way, or, by email, of every bulk email
(`bulk`, as CiviCRM's "No bulk emails") or of all email but what the person
just asked for (`all`, as its "Do not email"). Those two stop every topic
of the address.

An opt-out is only ever a real stop, told us by its own sender. Leaving a
box unticked isn't one, nor is CiviCRM's `not_opted_in`: neither undoes a
yes from another source.

What tells us is the row's `source`. Most are plain from the code that
records them: a broadcast's unsubscribe link or a mail app's own
Unsubscribe button, a reply or anything else staff record, the contact
preferences page, CiviCRM's lists and its check before a broadcast, and
WhatsApp. What isn't:

- **Luma's webhook**, `calendar.person.unsubscribed` (`/api/luma/webhook`,
  `lib/events/luma-webhooks.server.ts`), is a stop to events by email, as
  the calendar's emails are about events. Luma doesn't say whether it was
  an unsubscribe, a block or a spam report. `calendar.person.subscribed`
  closes the row, but Luma sends it for a new follower, not for one coming
  back.
- **The Luma import's pass over the calendar's contacts**
  (`recordContactsPass`) catches what the webhook doesn't: returns,
  removals, blocks, and anyone who left before the webhook was set up. A
  contact a full pass doesn't list is opted out, as `luma-contacts`, and
  an open opt-out of Luma's begun before it listed them again is closed.
- **A spam complaint** (`postmark-complaint`), from anyone, about any
  email, is an opt-out of every bulk email, beside the block it makes
  (`docs/concepts/letters.md`, "Email").

A new source is a name in the `CHECK` on `source`, and whatever records it.

**What being on Luma's calendar means.** Unsubscribing from one of the
calendar's emails, marking one as spam, or being removed or blocked by us
takes someone off the calendar's list of contacts. Following it again puts
them back as they were, with the date they first joined. Unfollowing
changes neither. We checked this with a staff member's own Luma account
against `/v1/calendars/contacts/list` in October 2026.

**What goes to CiviCRM.** Each opt-out of ours that CiviCRM takes goes to
its `updateSubscriptions` too, so Global's records and mail honour it, and
so do the opt-ins a person makes on the contact preferences page
(`lib/supporters/civicrm-updates.server.ts`, whose comments say which go
and why the rest don't). We never set "Do not email", "Do not SMS" or "Do
not phone". Those are a person's word to Global, which we honour
("Whether we'd contact someone", above), and nothing of ours could lift
them again. CiviCRM can refuse a resubscribe, which only Global's own
pages can change; the yes stays ours either way.

## The contact preferences page

`/contact-preferences` (`lib/supporters/email-settings.server.ts`) is where
anyone sees and changes what PauseAI UK sends them, and why. It opens only
from a link emailed to the address or texted to the number, which other
features make through `lib/supporters/preference-links.server.ts`. There are
three kinds of link:

- **One they ask for**, by their address, past Turnstile. A link goes only
  to an address we have, after the page has answered, and the page says
  the same either way, so neither its words nor how long it takes says
  whose addresses we hold. Only the link's token's hash is kept
  (`preference_links`).
- **One in every copy of a broadcast** (`/contact-preferences/m/<token>`),
  which opens the page with one button that opts out of what the copy went
  under. Following the link changes nothing, as mail scanners follow links
  nobody clicked. The button works forever; the rest of the page for a
  while after the copy went, then it offers a fresh link.
- **One in the answer to a stop in WhatsApp**, for the number alone. The
  page then has that number's texts and calls, with no email. Once the
  link has run out the page says to reply STOP, as there's no address to
  send a fresh one to.

As only its owner can open the page, a box ticked there is its owner
saying yes: a yes from the page (`preference_choices`), with the words
beside it, which wins over an older opt-out. An untick is an opt-out from
the page. Texts and calls are for the numbers of whoever has the address:
a box is ticked where any number says yes, ticking it is a yes for each
number, unticking it an opt-out for each, and leaving it changes none.

Turning off events by email, or every bulk email, takes the address off
our Luma calendar too ("What takes someone off the Luma calendar", above).
"No bulk emails" holds all of its email, which the person can lift there;
"Do not email" only Global can lift. Stop everything is an opt-out of
every bulk email, and of every text and every call to each of the numbers,
so no yes, then or later, gets past it till Restart.

Someone with "No bulk emails" who ticks a box to hear from us, on the march
form, Email your MP or a paper sign-up form, is emailed how to lift it,
saying where they signed up (`sendBulkNotice`). Nobody with "Do not email"
is.

## CiviCRM

Global's CRM, CiviCRM, is one of our sources (`civicrm_contacts`,
`lib/jobs/civicrm-import.server.ts`): every UK chapter contact its chapter
contacts API returns (`lib/server/outside-services/civicrm.server.ts`, with
`CIVICRM_CHAPTER_KEY`; [its
spec](https://github.com/PauseAI/pauseai-civicrm/blob/main/docs/chapter-contacts-api.md)
is in PauseAI/pauseai-civicrm, which is private). The hourly import pulls them
all, and keeps each contact's member details, its flags (on hold, "No bulk
emails", "Do not email", "Do not phone" and "Do not SMS") and its status on
the two UK lists, `newsletter` and `volunteer_updates`.

The only date CiviCRM gives is the day they joined. So each flag's and list's
`_since` is when a pull saw it change. Where that's the same as
`first_seen_at`, it was already so when we first saw the contact.

A contact a complete pull doesn't return has left the UK chapter, often by
saying no to sharing with us, though Global doesn't say why: it may have
moved abroad, been deleted or been merged into another contact. It's marked
`gone_at`, and its details and lists stop counting. If a pull returns many
fewer contacts than were there, nobody is marked gone, as that's more
likely CiviCRM's mistake, and the run says so, to tell Global.

A new hold blocks the address (`email_blocks`; `docs/concepts/letters.md`,
"Email"), as a problem of the kind `hold`, which staff can lift with a note on
the blocked addresses page. CiviCRM lifting the hold lifts the block too. The
chapter contacts API has no way to lift a hold, so staff lifting a block
leaves the hold there.

Two more of its actions are used: `updateSubscriptions`, for our opt-outs
and the opt-ins made on our page ("Opt-outs", above), and
`checkSuppression`, which says whether PauseAI may email each of some
addresses at all, whoever has them, just before a broadcast's copies go
(`docs/concepts/broadcasts.md`, "Broadcasts to supporters").

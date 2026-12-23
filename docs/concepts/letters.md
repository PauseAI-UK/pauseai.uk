# Letters and email

How letters and emails go out and how their replies come back: supporters'
letters to their MPs, our mailings to politicians, one-off emails, and the
sending that every email shares. Broadcasts to supporters are in
`docs/concepts/broadcasts.md`.

## Letters

Every letter to a notable person is a row of `letters`, with a child row
for what its kind has, joined as notable people are. Its status is one of
those in `lib/letters/status.ts`, and changes only through `transition()`
(`lib/letters/lifecycle.server.ts`), which logs the change in the letter's
history (`letter_events`), where replies and automatic replies go too. A
letter's ask is its campaign's or its mailing's, never its own.

**A supporter's letter** (`letters_from_supporters`) has its campaign and
subject, and the form entry of the person who sent it (`entry_id`;
`docs/concepts/supporters.md`, "Form entries"), which holds who they are. Each
sender email can send one letter per campaign, except to a test MP. A letter
goes through the letters inbox, and its row names the supporter's proxy
(`proxy_id`; "Letters through the letters inbox", below).

Two older kinds are kept, and nothing sends more of either:

- **Letters sent by Postmark**, each from an address of its own on
  `letters.pauseai.uk` (`postmark_mailbox`), with the sender on Cc. A
  reply to that address is forwarded to the sender and the policy team,
  and a person's reply is kept whole on the letter
  (`lib/letters/inbound.server.ts`).
- **Letters sent through pauseai.info's old form**, copied once from
  Airtable, each keyed by its record (`airtable_id`).

Both kinds have their text in `letter`, copied from the mail they went as
("Old letters", below).

**PauseAI's letter** (`letters_from_pauseai`) is one person's letter of a
mailing (`mailings`), which may make an ask. A mailing was either copied
once from Airtable's Emails table, as its letters went before the site
could send them, or written on the site.

A mailing written on the site (`lib/mailings/drafts.server.ts`) is a draft
until it's scheduled. It's to the politicians ticked for it on the
politicians list, by ID. That's a fixed list, which a later by-election
doesn't change. Scheduling fixes its recipients: each gets a scheduled
PauseAI letter, which keeps the values its fields had. Those with no
address, or a blocked one, are left out.

**A field's name says whose it is.** A mailing, a broadcast and a
campaign's letter are written in the same editor and saved the same way
(`lib/mailings/doc.ts`), each field by its name. A field about the
letter's reader has a plain name. A field about anyone else says who they
are:

| Letter            | Its reader   | The reader's name | Anyone else's name                   |
| ----------------- | ------------ | ----------------- | ------------------------------------ |
| Mailing           | a politician | `name`            | there is no one else                 |
| Broadcast         | a supporter  | `name`            | `mpName`, their MP's                 |
| Campaign's letter | an MP        | `name`            | `sender`, the supporter who sends it |

So `name` is a politician's in a mailing and a supporter's in a broadcast.
Every field works this way: `constituency` in a mailing is the politician's,
and `mpConstituency` in a broadcast is that of the reader's MP. A politician's
fields are written once, with their labels and how each is filled in, and each
letter offers some of them (`lib/politicians/letter-fields.ts`).

**Who a part is for.** A part of a letter goes only to those who meet its
condition, or with Except, to those who don't (`onlyFor` in
`lib/mailings/doc.ts`). A condition is a name. Who meets it isn't kept,
but worked out for every reader when the editor opens and when copies are
made, and each copy keeps what its reader met.

A condition about where a politician stands on an ask is
`<ask>:<level>`, a level being one the politicians list's Ask filter
offers, such as `frontier-ai-letter:signed`. In a mailing the politician
is the reader, in a campaign's letter the MP, and in a broadcast the
reader's MP. A condition uses the list filter's own words and SQL, so the
two can't disagree about who meets it.

A part about a broadcast reader's MP never goes to a reader with no MP, with
Only or with Except (`bodyFor()`). Readers with no MP are reached with "Except
those who have an MP". A field about their MP can go in any part about their
MP, or anywhere in a broadcast whose filter finds only those with an MP
(`onlyWithMp()`). It isn't enough that everyone a broadcast would go to today
has an MP, as who it goes to is worked out again when it sends.

Email your MP's form is told only those conditions its MP meets that some
published letter has a part for (`formConditions()`). So the site gives away
no more about where an MP stands than the letters do.

How a letter's history is laid out is in `docs/staff-pages.md`, "A
history".

## Letters through the letters inbox

Supporters' letters go to MPs from the letters inbox, a Gmail account used
for nothing else (`LETTERS_INBOX`, `lib/letters/letters-inbox.server.ts`). Each
side sees the other only as a proxy, a plus address on the inbox
(`proxies`, `lib/letters/proxies.server.ts`):

- the MP gets the letter from `"Jane Smith (via PauseAI)"
<letters+jane.smith@…>`;
- the supporter gets the MP's replies from `"Meg Hillier MP (via PauseAI)"
<letters+meg.hillier.mp@…>`.

The MP's office never sees the supporter's address. A supporter's proxy is
keyed by their email address, so it's the same in every letter. A proxy's
address is easy to guess, which is harmless, as only mail that Google
found is from one of a letter's two parties is relayed.

- **Sending** (`lib/letters/sending.server.ts`). A letter that passes the
  form's checks is kept, and never deleted for failing to send. It goes to
  the MP alone. The supporter's copy has Reply-To the MP's proxy, so Reply
  and Reply all reach only our proxies. What can't go at once waits for the
  `send-mailings` job. A letter whose send broke off with no answer may have
  gone, so it's never sent again, and staff are told to check.

- **Reading and relaying** (`lib/letters/letters-inbox-reading.server.ts`,
  `lib/letters/relays.server.ts`). The `read-gmail` job relays each message
  from one side to the other, unchanged. Nobody the office copied in gets
  it. Mail it can't account for is left in the inbox, labelled "Not
  understood", so the inbox holds only what needs a person.

- **Bounces.** When a letter to an MP bounces, the site blocks the address,
  emails staff and tells the supporter. Once the address works again the
  letter goes again, but only for a week (`RESEND_DAYS`): otherwise it could
  go months late, on the day someone corrected an address. The supporter is
  told either way. When mail to the supporter bounces, their MP's replies
  are held for staff to unblock the address, and after a day the MP's office
  is told they can't be passed on.

## How a copy went

A broadcast's copy to a supporter, a mailing's letter to a politician and a
campaign's letter from a supporter are each one copy of something sent to
many. What became of each is said the same way, in states that each have a
meaning, a colour and a count:

| State        | Colour | Means                                                                                                                                   |
| ------------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| scheduled    | grey   | a letter still to go                                                                                                                    |
| sending      | grey   | a letter going out now                                                                                                                  |
| to go        | grey   | a broadcast's copy still to go: its turn hasn't come yet, or it's going out now                                                         |
| held         | grey   | delayed: a broadcast's copy not there yet and still being tried, saying by what (below)                                                 |
| sent         | grey   | it went, and nothing has come back                                                                                                      |
| delivered    | green  | the provider says it arrived (Postmark and WhatsApp say so; Gmail never does)                                                           |
| read         | green  | WhatsApp says they read it                                                                                                              |
| replied      | green  | they replied: a state like the others, a good one, not a second tag                                                                     |
| answered     | green  | a letter's politician has answered its ask, however they told us                                                                        |
| to check     | blue   | they replied and no one has dealt with it yet, for copies whose replies can be dealt with                                               |
| opted out    | red    | this copy made them stop: pressed Stop, replied "stop", marked it as spam, unsubscribed                                                 |
| marked spam  | red    | a politician's office marked our letter as spam                                                                                         |
| error        | red    | our side broke: the provider refused it, a send was cut off so we can't tell if it went, we gave up, or it was delayed too long         |
| didn't reach | amber  | their address or number turned out dead on this send: a bounce, or a number not on WhatsApp                                             |
| not sent     | grey   | not sent, as expected: they'd opted out before, their consent ended, the address was already blocked, there's no address, we stopped it |

The principles:

- **One state a copy.** A copy shows one tag, and is in one count. Where
  more than one applies, the first in the code's order wins. That order
  puts a reply to check first, so it's never hidden, and a letter that
  didn't go before its politician's answer, so it says it didn't go.
- **The colour says how it feels**: red bad, amber sad, green good, blue
  for staff to do, grey normal (`docs/staff-pages.md`, "Status colours").
- **The tag says why after a colon** where there's a why: "Not sent:
  consent ended", "Didn't reach: not on WhatsApp". The copy's own page
  keeps the whole story, with the provider's own words.
- **Expected isn't bad.** A copy not sent for a reason we knew before it
  went (an earlier opt-out, a blocked address, no address) is grey, not
  red. Red is for what this send itself broke or caused.

The states are one set (`lib/letters/copy-states.ts`), with their words in
`lib/letters/copy.ts`, and every tag and count comes from it.

A letter is to check while a politician's reply to it waits for staff
(`replyToCheck`). For a mailing's letter, staff answer the reply. A
campaign's letter is the supporter's to answer, as the site relays the
reply to them, so staff record the politician's answer to the campaign's
ask, or say the reply needs nothing (`lib/campaigns/replies.server.ts`).

## Mailings to politicians

A mailing written on the site goes from a staff member's own Gmail, one
letter at a time, as if they'd written each. It has no unsubscribe link and
no consent check, as it's to public figures in their public role.

Each staff member connects their own Gmail on their page (`/staff/me`,
`lib/email/gmail-accounts.server.ts`). Once a Gmail is connected, any staff
member can send a mailing from it. The Google Cloud project's consent
screen is Internal, so only accounts in PauseAI's Google Workspace,
pauseai.info's as well as pauseai.uk's, can grant access, and the site
takes only the logged-in staff member's own address. The refresh token is
kept encrypted (`GMAIL_TOKEN_KEY`), and deleted on disconnecting.

- **From name.** A mailing goes in a name of its own, or in the name the
  Gmail sends as, but always from the account's own address. Gmail's other
  "Send mail as" addresses aren't offered, as one may be a Google Group's,
  whose replies don't reach the mailbox the site reads.
- **How many.** The site sends fewer a day from an account than Gmail allows
  (`GMAIL_DAILY_LIMIT`), so the person's own email still goes. A mailing to
  more people than that can't be scheduled.
- **When a send breaks off** with no answer, the letter may have gone, so it
  isn't sent again. The mailing finishes without it, and its page shows the
  letter in red for a person to check (`lib/mailings/sending.server.ts`).
- **Reading** (`lib/jobs/gmail-reading.server.ts`). The site reads only the
  headers of a mailbox's new messages, and fetches whole only bounces and
  messages in our letters' threads. A Gmail thread is in one place: once a
  message of it is on a letter, all of it is the letter's, whoever wrote it.
- **Replies to check** (`lib/mailings/replies.server.ts`). A politician's
  reply waits for staff until someone answers it, presses Nothing to do or
  sets the politician's answer to the mailing's ask. Any staff member can
  answer from the policy team's shared mailbox. A reply that came to a
  person's own mailbox can be answered only by them.

## Old letters

The letters written before the site could send them were read once from
Joseph's and policy@'s mail, so each one's text, diff and replies show on its
page. What was read was joined to the letters copied from Airtable, or added
as letters of mailings made for it, each with a key in `old_letters_key`.
Replies were kept on their letters, and the rest as one-off emails.

The August 2025 DeepMind letters went from Joseph's personal Gmail, which the
site can't read. So their text is put together from another mailing's template
and each person's latest letter before it, and a letter's page says it's not
exactly what they received.

## One-off emails

A one-off email is a thread with a politician that isn't a letter of a
campaign or mailing: Joseph's own emails, a volunteer copying policy@, an MP
writing to us. `lib/letters/one-off-emails.server.ts` keeps each message
whole, in Netlify Blobs with a row in `one_off_messages`, in its thread
(`one_off_threads`). Staff read them, and can't change them, on Correspondence
(`/staff/politicians/correspondence`) and on the politician's and the
supporter's pages.

- **What counts** (`lib/letters/one-off.ts`): a message counts if it has:
  - an address a politician has or has had (past ones come from the audit log);
  - an address on a politician's own domain; or
  - an address on a parliament's domain.

- **Whose it is.** A thread shows under each politician it's with, going by
  the politician book (`lib/letters/book.server.ts`): every address a
  politician has or has had, their own domains, the forms of parliament
  address their name or seat makes, and those that look to be their
  office's, such as a caseworker's. This is worked out again after each
  import of politicians, and whenever staff change a politician's addresses,
  so correcting an address also corrects old threads.

- **Adding an address.** Staff can add an address to a politician, on their
  page. The next read of Gmail then finds that address's old mail. Staff can
  also remove one they added, or one guessed to be their office's, which
  isn't guessed again.

- **Forwards** are shown as the messages they carry, worked out as the page is
  shown, so old ones get better as the parser does
  (`lib/email-parsing/forwards.ts`).

- **What's kept.** A thread that counts is kept whole, whoever wrote each
  message. A message in a letter's thread is the letter's instead ("Mailings
  to politicians", above). A message we sent isn't kept.

- **Quotes.** The From, Sent, To and Cc of a forwarded or quoted message also say
  a thread is with a politician. Volunteers forward their emails to us, so policy@
  and the group's archive, which are shared mail, are searched this way. Joseph's
  other mail isn't. It's found by its headers alone, so that the rest of his mail,
  apart from the threads found, stays private.
- **New threads** are kept from policy@'s and joseph@'s mail alone. Everyone
  else copies policy@ into their own emails with politicians.
- **Mail that matches nothing,** in policy@ and the group's archive, isn't
  kept. Only its Gmail ID is, for a notification that asks staff to look at
  it in Gmail (`docs/concepts/staff-and-jobs.md`, "Notifications").
- **Someone else on a thread.** A thread with anyone on it who's neither a
  politician, on a parliament's domain, nor at PauseAI is marked so
  (`threadsWithSomeoneElse()`). A politician's page names such a thread
  by who it's from, and it's never counted as waiting for the politician's
  reply.

## Email

Everything the site sends, to anyone, goes through `sendWith()`
(`lib/email/email.server.ts`), most of it by `send()`
(`lib/email/sending.server.ts`), with its purpose, one of those listed in
`lib/email/purposes.ts`, such as `letter` or `broadcast`. Each try is logged
(`email_sends`). It goes by Postmark or by a connected Gmail, which is a staff
member's or the letters inbox ("Mailings to politicians" and "Letters through
the letters inbox", above). An `imported` row is a letter Joseph sent, read
from his Sent mail.

Every email has its words as HTML as well as text, so a mail app shows it in
its own font. Its links are left as written, so a link to a page of someone's
own never goes through Postmark's address.

An email that doesn't go is blocked, refused, to try again later, or may have
gone (`UnsentEmail` in `lib/email/email.server.ts` says what each means). The
last is when the send broke off with no answer. **An email that may have gone
is never sent again**, whatever it was: it's left for a person to check.

Admins read the log at `/staff/admin/sent-emails`
(`lib/oversight/sent-emails.server.ts`). A row never shows the email's
text.

Every address an email is to, Cc'd or Bcc'd to has a name with it: the
person's own name on their own address (`mailbox()` in
`lib/email/mailbox.ts`), and their name with "(via PauseAI)" on a proxy.
The exception is staff: we don't know a staff account's name, nor a shared
inbox's, so a notification or an event owner's email goes to the address
alone.

When something needs a person, it's a notification
(`docs/concepts/staff-and-jobs.md`, "Notifications"), emailed to the staff
it's for. Two alarms go another way. Letters to MPs waiting too long to go
turn the "letters-queue" health check red, which the outside monitor posts in
Discord (`docs/operations.md`, "The health checks"). And the backup Worker
emails its own problems, to its `ALERT_TO` (`backup/README.md`).

When an email bounces or its recipient marks it as spam, the problem is
recorded against the address (`email_problems`). A bounce or complaint is
about an address, not about the email that found it out: a hard bounce or
a complaint blocks the address (`email_blocks`), and nothing is sent to a
blocked address, for any purpose. Staff see blocked addresses on two pages
over the same tables (`lib/oversight/blocks.server.ts`), split by whether
the address is a politician's now:

- politicians' blocked addresses, on Addresses to fix
  (`/staff/politicians/addresses-to-fix`), and on the politician's page;
- every other (supporters', staff's and unknown ones), and every number
  WhatsApp couldn't deliver to, on `/staff/supporters/blocked-addresses`.

Staff can unblock an address that bounced, but not one that complained. The
audit log keeps their note of why.

What a bounce means depends on the email's purpose, so a purpose can have a
hook (`lib/email/delivery-problems.server.ts`). A letter's marks it bounced
and tells staff. Most purposes need nothing beyond the block.

An address with "Do not email", in CiviCRM or as an opt-out of all email,
gets only what the person just asked for or did: a link to the contact
preferences page, a letter's copy and their MP's replies to it, which to
them is mail from their MP that we pass on, and the like (`TRANSACTIONAL`
in `lib/email/email.server.ts`). Any other is refused.

A new kind of email is a new purpose. It needs:

- an entry in `PURPOSES` (`lib/email/purposes.ts`), which says whether it
  goes to an address with "Do not email", what kind it counts as among
  blocked addresses and whether erasing a supporter deletes it;
- a name for staff in `lib/email/copy.ts`;
- its name in the `email_sends` CHECK, in a migration;
- a hook, if a bounce should change anything;
- if the email is about one record, as a letter is, a column of
  `email_sends` pointing at that kind of record, as `letter_id` does.

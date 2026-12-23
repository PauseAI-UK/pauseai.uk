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
reader's MP. The menu's choices and words are the lists' filters', and so
is the SQL that finds who meets what (`standings()` in
`lib/asks/invited.ts`, and `GOING_TO` and `WROTE_IN` in
`lib/supporters/records.server.ts`). The list's filter finds people with
it, and a letter reads each reader's with it, so the two can't disagree.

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

- **Sending** (`lib/letters/sending.server.ts`): a letter that passes the
  form's checks is kept, `queued`, and never deleted for failing to send. The
  letter goes from the supporter's proxy to the MP alone, then the supporter's
  copy from their proxy to them, with Reply-To the MP's proxy, so Reply and
  Reply all reach only our proxies. What can't go at once waits, with its
  reason, for the `send-mailings` job (`lib/letters/queue.server.ts`). A
  letter that can be sent and has waited for hours turns the "letters-queue"
  health check red. A letter, copy or relay whose send broke off with no
  answer doesn't wait: Gmail may have taken it, so it's left `sending` and a
  later run marks it uncertain, for a person to check. That run reports it as
  an amber problem, which tells staff whose Sent mail to look in: the letters
  inbox's, or for a mailing's letter, the mailbox the mailing went from. The
  supporter's page says we have the letter, and that someone will check it
  reaches their MP.

- **Reading and relaying** (`lib/letters/letters-inbox-reading.server.ts`,
  `lib/letters/relays.server.ts`): the `read-gmail` job reads the letters
  inbox, Spam included, as all of its mail is ours, and relays each message
  from one side to the other, the same message, byte for byte. Nobody the
  office copied in gets it. Mail the read can't account for, such as one from
  a stranger or a forgery, is labelled "Not understood" and left in the inbox,
  so the inbox holds only what needs a person. It's a problem of the run,
  which emails staff once (`docs/concepts/staff-and-jobs.md`, "Notifications").

- **Bounces**: when the letter, or a relay to the MP, bounces hard, the site
  blocks the MP's address, emails staff, and tells the supporter, in our own
  words, in their copy's thread. If that notice can't go as the bounce comes,
  a later run of the queue sends it (`tellOfBounces` in
  `lib/letters/queue.server.ts`). Once staff unblock the address, or the MP's
  address changes, what bounced goes again and the supporter is told
  (`resendAfterFix`). That lasts a week (`RESEND_DAYS`). After that, what
  bounced never goes again, and the supporter is told so, once. Otherwise a
  letter could go months late, on the day someone corrected an address.

  When the supporter's copy, or a relay to them, bounces, the site blocks
  their address and holds later relays to them, in case staff unblock it.
  If a relay is still held a day on, the MP's office is told once that it
  can't be passed on (`lib/letters/held-replies.server.ts`).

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
- **Delayed, by what.** A broadcast's held copy is delayed, its tag saying
  by what: WhatsApp turned it away for now, Postmark soft-bounced it, or
  Postmark took it and has said nothing of it since. One still delayed at
  its broadcast's finish is an error, saying the same, as it never will
  arrive.
- **Expected isn't bad.** A copy not sent for a reason we knew before it
  went (an earlier opt-out, a blocked address, no address) is grey, not
  red. Red is for what this send itself broke or caused.

The states, their colours and their words are one set
(`lib/letters/copy-states.ts`, `lettersCopy.copyStates` in
`lib/letters/copy.ts`), and each copy's tag and the counts come from it
(`CopyStatus.tsx` in `app/(staff)/staff/_components/letters/` and
`CopyCounts.tsx` in `app/(staff)/staff/_components/mailings/`). A broadcast
works its copies' states out in SQL (`COPY_STATE` in
`lib/broadcasts/copy-states.server.ts`). A letter's state is worked out twice,
in TypeScript for its tag wherever it's shown (`letterState`) and in SQL for
counting and listing by state (`letterStateSql`), and a test checks they agree
for every status.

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

- **From name.** A mailing goes in a name of its own, or with none, the name
  the Gmail sends as. It always goes from the account's own address. Gmail
  could send as the account's other "Send mail as" addresses, but some may be
  a Google Group's, which the API can't tell from an alias. Replies to a Group
  don't reach the mailbox the site reads.
- **Scheduling** needs the Gmail the mailing is from to be connected, and
  no more recipients than one account sends in a day. The site sends fewer
  a day from an account than Gmail allows, counting every mailing
  (`GMAIL_DAILY_LIMIT`), so the person's own email still goes.
- **Sending** (`lib/mailings/sending.server.ts`): the `send-mailings` job
  sends each due mailing's letters at Gmail's pace, checking each just before
  it goes. A mailing's time is one of the job's runs (`SENDING` in
  `lib/staff-time.ts`). A letter a run left marked sending, or whose send
  broke off with no answer, is marked `uncertain`, not sent again, as it may
  have gone: a person checks (`uncertainLetters` in
  `lib/letters/sending.server.ts`). A mailing doesn't wait for an uncertain
  letter, so it finishes, and its page shows the letter in red.
- **Message-IDs.** Every letter of a mailing goes with a Message-ID of ours,
  so a reply is matched by the IDs it names. Gmail sometimes sends a letter
  with one of its own instead, so the site asks which it went with, and keeps
  that (`email_sends.rfc_message_id`).
- **Reading** (`lib/jobs/gmail-reading.server.ts`): the `read-gmail` job
  fetches only the reply headers of each mailbox's new messages. It
  fetches whole only the messages in our letters' threads, and bounces. A
  reply is kept on its letter (`letter_replies`, the message in Netlify
  Blobs, which the backup Worker copies; `backup/README.md`). A Gmail
  thread is in one place: once a message of it is on a letter, every other
  message in it is the letter's too, whoever wrote it, and any kept as a
  one-off email moves onto the letter (`claimOneOffs`,
  `lib/letters/replies.server.ts`).
- **Replies to check** (`lib/mailings/replies.server.ts`). A reply from the
  politician's side, not automatic, waits for staff until something at or
  after it in the thread deals with it (`replyToCheck` in
  `lib/letters/copy-states.ts`). Only Nothing to do is kept; the rest is
  worked out each time. A staff member setting the politician's answer to the
  mailing's ask deals with it; an import setting the answer doesn't. Only the
  policy team's shared mailbox (`POLICY_INBOX`) can be answered from by any
  staff member; a reply that came to a person's own mailbox has Reply only for
  them. An answer whose send broke off with no answer isn't sent again, and
  the reply says under it to check the mailbox's Sent mail.

## Old letters

The letters written before the site could send them were read once from
Joseph's and policy@'s mail, so each one's text, diff and replies show on its
page. What was read was joined to the letters copied from Airtable, or added
as letters of mailings made for it, each with a key in `old_letters_key`.
Replies were kept on their letters, and the rest as one-off emails.

- **What's stored.**
  - For a mailing: its template in `imported_text`, in `body`'s format, its
    subject and who it went from.
  - For each letter that fits the template: its greeting and own paragraph, in
    `merge_values`. For one that doesn't: its whole text, in `own_text`.
  - For a letter's sent email: an `email_sends` row with `imported`, its real
    date, Message-ID and Gmail thread, so the site's regular read joins later
    replies and bounces to it. As the row keeps its date, it doesn't count against
    `GMAIL_DAILY_LIMIT`.
- **Letters whose text we can't read.** The August 2025 DeepMind letters went from
  Joseph's personal Gmail, which the site can't read. Their template is another
  mailing's, and each letter's own paragraph is that of the person's latest
  letter before it. The mailing is marked `imported_text_approximate`, and a
  letter's page says it's not exactly what they received.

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

  Whose it is, the politicians a thread shows under, goes by the politician
  book (`lib/letters/book.server.ts`): each address a politician has or
  has had, those in `politician_addresses`, each domain of their own
  (`politician_domains`), and the forms of parliament address their name
  or seat makes (`addressForms`). A form two politicians make is no one's.

  An office's address is a parliament address that's no politician's but reads
  as a person's own (`first.last@`), seen only in threads with one politician,
  such as their caseworker's. Relinking works these out again each time.

- **Relinking** (`lib/letters/one-off-relink.server.ts`) works out every
  thread's politicians (`one_off_thread_people`) afresh from its messages'
  addresses, the addresses and names they quote, and the book as it is. It
  runs at the end of each body's import, and when staff add or remove an
  address, or set a politician's email. Outlook quotes a colleague in
  Parliament by name alone ("HILLIER, Meg"), so a quoted name with no
  address links the politician it names. A thread through the House of
  Lords' shared inbox, which the House forwards to the Lord its subject
  names ("For Baroness Verma: …"), links that Lord.

- **Aliases.** Staff add an address to a politician by hand, in the bubble
  their email opens on their page. The site passed over that address's mail
  before it was known, so the next read of Gmail searches policy@ and joseph@
  for it, and keeps what counts. Staff can remove an address they added, or
  one guessed to be their office's, which is then kept as `rejected` so it
  isn't guessed again.

- **Forwards.** A forward is shown as the messages it carries, each rebuilt from
  its quoted headers and marked so (`lib/email-parsing/forwards.ts`).
  This is worked out as the page is shown, from the kept message, so every
  forward gets better as the parser does.

- **What's kept.** A message is kept once, by its Message-ID, and threaded across
  mailboxes by In-Reply-To and References, as each mailbox has its own Gmail
  thread IDs. A thread that counts is kept whole, within the mailbox it was found
  in: what came before the message that counts and what comes after, whoever
  wrote it. A message in a letter's thread is the letter's instead ("Mailings to
  politicians", above). A message we sent, Postmark's included, isn't kept.

- **Quotes.** The From, Sent, To and Cc of a forwarded or quoted message also say
  a thread is with a politician. Volunteers forward their emails to us, so policy@
  and the group's archive, which are shared mail, are searched this way. Joseph's
  other mail isn't. It's found by its headers alone, so that the rest of his mail,
  apart from the threads found, stays private.
- **New threads.** The regular read keeps policy@'s and joseph@'s threads by the
  same rule (`keepsPoliticianThreads`). Everyone else copies policy@ into
  their own emails with politicians.
- **Mail that matches nothing,** in policy@ and the group's archive, isn't
  kept unless its thread comes to be kept. Only its Gmail ID is
  (`unmatched_mail`). A notification counts these, and uses the IDs to read
  each sender and subject again when its email is sent
  (`docs/concepts/staff-and-jobs.md`, "Notifications").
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
its own font, wrapped to its window. Postmark is told to leave links as
written (`TrackLinks`), so a link to a page of someone's own never goes
through Postmark's address.

An email that doesn't go comes to one of four things (`UnsentEmail` in
`lib/email/email.server.ts`), and what sent it says what it does about
each:

- **blocked**: its address is blocked or has "Do not email" (below), or
  Postmark had suppressed it;
- **refused**: Gmail or Postmark answered that it won't take this email;
- **later**: nothing went, for a reason that isn't the email's, so it's tried
  again. Some of these pass by themselves, such as a sending limit or an
  outage. Others last until someone fixes the account, such as a refused or
  missing token, a disconnected Gmail, or a Postmark account not yet approved.
  Each provider's binding says which, from its own statuses and codes
  (`sendFault`);
- **may have gone**: the send broke off with no answer once the email was
  handed over, so the provider may have taken it. It's never sent again.
  What was being sent is left as it was taken, for a person to check, and
  reported: a letter, its copy and a relay become uncertain, a broadcast's
  copy fails as never finished, and staff's answer to a reply is kept as
  sent.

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

Staff can unblock an address that bounced, which asks Postmark to send to it
again, on both its streams (`unsuppress`). A complaint can't be unblocked.
Unblocking a number forgets that WhatsApp couldn't deliver to it, so the
next text tries it. Either goes in the audit log, with the note of why.

What a bounce means depends on the email's purpose, so each purpose can
have a hook, which its feature hands the sending layer
(`lib/email/delivery-problems.server.ts`; letters' are in
`lib/letters/bounces.server.ts`). A letter's hook marks the
letter bounced and tells staff. A purpose without a hook needs nothing
beyond the block.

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

# Domain concepts

The things the site's features are built from, and how far each is
generalised. A new feature should use these, or grow one, rather than make
its own: a new kind of email is a new purpose of the one email concept, not
a second email system. The features themselves are listed in the README;
where their code goes and how it's written is in `docs/code-structure.md`,
whose "Feature folders" says which staff feature holds each.

Each section says what the concept is, where it lives, how to add another
of its kind, and what it doesn't cover yet.

## A full history of everyone

We keep the whole history of our activity with everyone: every letter,
email, signature, meeting and status, for politicians and supporters
alike. A record is never deleted because it stopped being current. A
politician who leaves office, a person a source no longer lists or an event
taken off Luma is marked as such and kept, along with everything that points
at it. What came from an outside source says which one, so a page can say
"from Airtable" rather than present it as something staff set. The one
exception is erasure: a supporter who asks to be forgotten is removed
(`docs/data-protection.md`).

What a letter said is kept where we need it to do the job:

- A supporter's letter to their MP, and every message between them and the
  MP's office, are kept whole, as the site relays them ("Letters", below).
  They can show the supporter's political opinions and personal
  circumstances, so only staff with `supporters` see them, and erasure
  deletes them.
- Letters sent before the letters inbox have their text too, copied once
  from Airtable's copy or the one Bcc'd to the policy team ("Old letters",
  below).
- A letter PauseAI sends a politician, and their reply, are kept in full,
  since they're our own words and a public figure's answer in their public
  role.
- Every other thread with a politician in the policy team's mailboxes is
  kept in full too ("One-off emails", below).

## Notable people and politicians

Everyone we campaign at is a notable person (`notable_people`). For now
they're all politicians: MPs, peers, MSPs, members of the Senedd and the Northern
Ireland Assembly, and others (`HOUSES` in `lib/politicians/filters.ts`).

A notable person has what all kinds share:

- a name as they're known in public, with any title that's part of it
  ("Lord McFall of Alcluith");
- a salutation, which follows "Dear" ("Sir Iain", "Lady Smith", "Lord Bishop"):
  made by a rule from what their body lists (`lib/politicians/salutation.ts`), which
  staff can correct, saying why. Where the rule can't tell, as for a new MSP or member
  of the Senedd whose gender Wikidata doesn't know yet, it's their name,
  marked to check (`salutation_to_check`), and made again once it can.
  Where their body records their title (an MP's in Parliament's list name,
  as "Badenoch, Mrs Kemi"; a peer's, which is their displayed name; every
  MLA's), that's how they asked to be addressed, so each import makes their
  salutation from it, over ours, unless staff have set ours by hand. Then it
  keeps ours, and reports the difference as a problem on the run, for staff
  to check. Each import also reports a salutation that doesn't spell the
  name as it's written, case and all ("Mr Mckee" for Ivan McKee), and one
  without the Sir or Dame Wikidata records, which no body's list shows
  (peers aside, whose title outranks it). Gender is read only to choose Mr
  or Ms, never kept;
- an email, if we know it;
- notes;
- Airtable's markers (important target, personal connection), which staff
  turn on and off in the band at the top of their page;
- a status: `in_office`, `died`, `retired` or `left_office`.

A politician (`politicians`) adds a house, a constituency if they have one,
a party and a country. The child row joins its parent by a composite foreign
key `(id, kind)`, so it can only be the kind its parent says. Everything
else points at the parent. So a new kind of notable person, such as
journalists, is a new value of `kind` and a child table, and changes nothing
else. A politician who leaves office is marked, never deleted, so their
history stays.

Where they come from:

- **Each body's own list**, imported nightly
  (`lib/politicians/imports.server.ts`): Parliament's, both Houses, from its
  Members Data Platform; the Scottish Parliament's, the Senedd's and the
  Northern Ireland Assembly's, from their open data. Each politician keeps
  the ID their body gives them (`politicians.official_id`; the Commons and
  the Lords share Parliament's), and is matched by it, or the first time by
  name, and an MP by their seat. An import adds new members, updates names,
  parties, seats and emails, and marks those no longer listed as having left,
  with why, where Parliament says. It's held for staff to apply or discard if
  it would change more than 20 politicians at once, rename anyone, or give an
  MP a constituency that isn't the ONS's name for it, as no postcode would
  find them. Parliament's import also checks every constituency has one MP in
  office, keeps the test MPs in step, and, like each import, saves each
  address and domain the body lists, which say whose a one-off email is, then
  relinks the one-off emails ("One-off emails", below).
- **A politician's email** stays as it is while their body lists it, or lists
  none, or never listed it (a Lord's own address, found by staff); it moves to
  the one the body lists only once the body stops listing it. The House of
  Lords' shared inbox, which most Lords list as their only address, is never
  anyone's: a check constraint refuses it (`SHARED_INBOXES` in
  `lib/letters/one-off.ts`). Staff can set anyone's email by hand, saying
  why: the audit log refuses a staff member's change of email or salutation
  without a note (`audit_log_edit_note`). The old address stays theirs, for
  linking emails, as a previous main address.
- **Airtable's UK Parliamentarians**, which the policy team kept, is no
  longer read. Its salutations, markers and notes were copied before then;
  each politician who was in it keeps their record's ID (`airtable_id`).
  Nobody is deleted: a politician who leaves their body is marked as left.
- **Test MPs** are fixed, each found by a test postcode (`lib/politicians/test-mps.json`,
  ZZ99Z\*) and each standing for one case: an ordinary MP, one who has
  signed, one with no email, one whose email bounces. A new case that a
  person would see gets a new test MP.

Only an MP in office in the Commons is found by postcode. Writing to anyone
else would need a way to find them (a region for an MSP, a list for peers).

The politicians list and the top of a politician's page count their emails
each way. Both show the same two numbers, counted in SQL for every
politician at once (`lib/politicians/email-counts.server.ts`):

- **Emails to them**: the letters to them that went, supporters' and
  PauseAI's, and each message on their one-off threads ("One-off emails",
  below) from anyone but their office.
- **Emails from them**: each message kept on a letter's thread that isn't
  ours, the supporter's or an automatic reply, and each one-off message from
  their office that isn't ours or, going by its subject, automatic. Their
  office is an address of theirs, one on a domain of their own, or any
  parliament's address. A letter marked answered (`replied_at`) with no
  message of the answer kept counts none.

The list sorts by them as `sort=emailsToThem` and `sort=emailsFromThem`.

The list's First activity and Last activity are the first and last time we
did something with a politician, or they with us (`POLITICIAN_ACTIVITY` in
`lib/politicians/records.server.ts`): a letter written to them, their reply to one,
their answer to an ask, on the day it was given if we know it, or a one-off
message that counts as an email to them or from them, above. So someone
whose only contact is a one-off thread has both dates, and the sort by
either finds them.

## Asks

Something we ask notable people to do whose answer we record: sign
something, such as a letter, a statement or an early day motion, or come to
an event (`asks`, `lib/asks/asks.ts`). Each has a slug, a title, a kind
(`letter`, for anything signed, or `event`), a date, and a link to what's
signed or the event.

Staff add, change and delete asks on `/staff/politicians/asks`, or from a mailing's Ask,
within these rules:

- The slug is made from the title and the date's month and year, and never
  changes.
- The kind is fixed once anyone has answered. Those staff marked invited
  (below) haven't, and follow a change of kind.
- An ask can be deleted only while no answer, campaign or mailing refers to
  it, and nobody is marked invited to it.
- The asks `lib/asks/asks.ts` names (`NAMED_ASKS`: the Frontier AI letter,
  ControlAI's letter and statement, and the superintelligence EDM) can be
  changed there but never deleted, as campaigns, the public list of
  signatories and the imports depend on them.

A person's answer to an ask is a status (`ask_statuses`): one row per
person per ask, with a status, a date, a note, and who set it. Someone who
hasn't answered has no row, unless staff marked them invited. Each kind allows its own statuses
(`ask_kind_statuses`, mirrored by `ASK_STATUSES`): a letter allows `signed`,
`other` or `declined`, and an event `going`, `other` or `declined`. An
`other` answer's note says what it was,
such as "Tentatively said yes". A foreign key on `(ask_kind, status)`
refuses any status not in that table, and a new status is a row there.

**Invited.** Someone asked who hasn't answered is invited. It's worked out,
not kept, for anyone a letter put the ask to: a supporter's letter puts its
campaign's ask, and one of ours its mailing's, once it has arrived, may
have, or is on its way (`ASKING_STATUSES`, `askingLetters()` in
`lib/asks/invited.ts`). A letter that bounced, or was refused, stopped or
skipped, never reached them. For someone asked another way, in person or by
a one-off email, staff mark them: a row with the status `invited`
(`INVITED`), which either kind allows, with a note of how they were asked.
So where someone stands on an ask is one of three things (`standing()` in
`lib/asks/asks.ts`):

- an answer, whatever letters went;
- invited, by that row or, with no row, by a letter;
- never asked, with neither.

Invited isn't an answer. Whatever counts or finds answers leaves the row
out (`answerSql()`, `isAnswer()`): an ask's counts, "Any reply" in the
politicians list's filter, a mailing's and a campaign's count of who
answered, a part of a letter for any reply, the kind being fixed, and what
Email your MP is told an MP has done for each campaign. The words for it follow the
ask's kind, as the yes does: asked to sign a letter, invited to an event
(`standingWord()` in `lib/asks/copy.ts`).

A politician's page lists the asks they've answered or are invited to, and
its form sets any of the three: invited, an answer, or never asked, which
clears the row. When a letter asked them, never asked isn't offered, and
invited is what clears an answer. The politicians list's Ask filter finds
everyone asked, answered or not, until it's told one way or more: those
asked with no reply yet, any reply (`REPLIED`) or one answer, or those never
asked (with no ask chosen, no answer is offered or taken from the address).
A choice like "Asked (no reply)" names the waiting state wherever it's
one choice among the answers: that filter, a politician's form and the
ask page's columns. Its Asks column
lists answers. Filtered by an ask, that column is the ask's own instead,
headed with its title and saying how each stands on it.

Staff set statuses by hand, with a note, for every ask but three, which
imports set (`IMPORTED_ASKS`). Two come from controlai.org (`updated_by`
`controlai`):
ControlAI's letter to the Prime Minister, from the names in its PDF
(`lib/jobs/controlai-import.server.ts`), and its UK campaign statement, from its
page's links to each supporter's page on their body's site, by the ID their
body gives them or the name in the page's address
(`lib/jobs/controlai-statement-import.server.ts`). As every sitting politician is
on our list, a link the statement's import matches to no one is a problem of
its run. The third is EDM 1133, the early day motion for a global pause on
superintelligent AI, which MPs sign: its import reads its signers from
Parliament's API for motions, by Parliament's ID for each, dated the day
they signed, leaving out those who withdrew (`lib/jobs/edm-import.server.ts`,
`updated_by` `parliament`). An EDM is open to sign until Parliament's
session ends. Statuses with `updated_by` `airtable` were copied from Airtable's
records before the site kept answers itself. Staff change them like any
other.

`/staff/politicians/asks` lists the asks, newest first: who asks each, how many are
invited and how many gave each answer, how many were written to and how
they were asked. An ask's own page (`/staff/politicians/asks/[slug]`) says what was
asked, in the words a politician's page uses, then has a column of those
invited, then one for each answer, each with its first few people, and
lists the campaigns and mailings that put it, by date. A column leads to all
its people on the politicians list, out of office too when any of them are.
Both pages leave out the test politicians, as that list does. An ask has no
letters of its own. Its form is at `/staff/politicians/asks/[slug]/edit`.

## Campaigns

One letter many supporters send, for an ask or for none (`campaigns`): sign
the letter to the PM, come to the Sobel bill's debate. Each is keyed by its
slug, which its page's URL and its letters use, and its row names its ask.
Its page, the page's words and its attachments are in code (`campaigns` in
`lib/content/email-your-mp.ts`). A campaign an MP can have done also names
the status of its ask that means they have. A test checks each campaign in
code has a row with the same title and ask. pauseai.info's old campaigns
have a row and no code.

Its subject and letter are staff's, written on the staff site and kept in
`campaign_letters` (`lib/campaigns/campaign-letters.server.ts`). A row is a
version, published or the draft staff are working on, at most one a
campaign. The letter is a mailing's (`lib/mailings/doc.ts`): the MP's
salutation, name and constituency and the sender's name as fields, and
parts only for MPs who stand somewhere on an ask, such as the bill's thanks
to an MP who signed ControlAI's letter ("Who a part is for", below). Publishing stamps the draft with when
and by whom, and the database refuses any change to it after that.
Supporters start from the latest published version: the write step
(`/campaigns/<slug>/write`) reads it on each visit, and says the campaign
isn't open until there's one. A letter keeps the version it started from
(`campaign_letter_id`) and the draft filled in for its MP (`draft`), and
the server rebuilds that draft from the version the form says it began
with, so how much the supporter changed is measured against what they
were given. Letters from before staff could edit the letter have no
version.

The list in code is in priority order: a person writing to their MP is
shown the first campaign whose ask that MP hasn't met. So the last campaign
is one nobody has done, and there's always one to move on to.

A new campaign in the code is an entry in that list, its row in a
migration, its page in `app/(site)/campaigns/<slug>/`, and a link in the
nav. Staff then write and publish its letter.

Staff can make a campaign themselves, with no code, from New campaign on
`/staff/supporters/campaigns` (`lib/campaigns/made-campaigns.server.ts`): its title and
the ask it puts, if any, in a form laid out as an ask's. Its row names who
made it and when (`created_by`, `created_at`), which no other campaign's
does. Its slug is made from its title, and is never one a campaign or a
page in the code has. Its letter is written and published from its page as
any campaign's is. Edit, on its page, changes its title and ask, keeping
its slug, so links already sent still work. Once supporters have written
letters for it, its ask is fixed, as its answers are counted by it, and it
can't be deleted; until then Delete takes it and its letter's versions.
Each one made, changed or deleted is logged. Its page, `/campaigns/<slug>`
(`app/(site)/campaigns/[slug]/`), is its title over the form, with no words
or attachments of its own, and its write step is open once its first letter
is published. It isn't in the nav, and no other campaign's page moves anyone
on to it, as that order is the code's list.

Staff see a campaign as a mailing, from supporters rather than PauseAI.
`/staff/supporters/campaigns` lists them under the month of each one's most recent
letter, with a mailing's counts. A campaign's page
(`/staff/supporters/campaigns/[slug]`, `lib/campaigns/campaigns.server.ts`) has:

- its header;
- how many answered its ask;
- "The letter", with each version of its text and how much people changed it,
  and for a campaign in the code or made by staff, a way to edit it
  (`/staff/supporters/campaigns/[slug]/letter`): the draft beside a preview for an MP
  chosen as a mailing's preview chooses, then Publish;
- "Letters", the list its counts choose among.

A campaign in the code's list, or made by staff, has its published versions, newest first,
each with how many letters started from it, then the letters from before
there were versions, each of which keeps its own draft. One of
pauseai.info's old campaigns has a version for each commit of its form that
was live when a letter was written
(`FORM_VERSIONS` in `lib/content/pauseai-info-form.ts`).

## Letters

Every letter to a notable person is a row of `letters`: its kind, the
person, when it was made and sent, and its status. Any letter's status can
be `sending`, `sent`, `uncertain`, `not_sent`, `bounced` or
`spam_complaint`. A supporter's can also be `queued`, and PauseAI's
`scheduled`, `cancelled` or `skipped`. Everything that happened to a letter
is logged (`letter_events`), replies and automatic replies included. A child
row adds what its kind has, joined as notable people are:

- **A supporter's letter** (`letters_from_supporters`): the campaign and subject,
  and the form entry of the person who sent it (`entry_id`; "Form
  entries", below), which holds their name, email, the first line of their
  address, postcode and consent. Each sender email can send one letter per campaign, except to a
  test MP. A letter goes through the letters inbox, and its row names the
  supporter's proxy (`proxy_id`; "Letters through the letters inbox", below).
  Two older kinds are kept, and nothing sends more of either:
  - **Letters sent by Postmark**, each from an address of its own on
    `letters.pauseai.uk` (`postmark_mailbox`), with the sender on Cc. A
    reply to that address is forwarded to the sender and the policy
    team (`forwardReply`, `lib/letters/inbound.server.ts`). A person's reply
    is also kept whole on the letter, as one read from Gmail is. It's kept
    from the whole message, which Postmark's inbound webhook carries when
    the server has `RawEmailEnabled` on. The kept reply's account is the
    letter's own address, and it has no Gmail IDs. Our forward of the reply,
    read from policy@, isn't kept again.
  - **Letters sent through pauseai.info's old form**, copied once from
    Airtable, each keyed by its record (`airtable_id`).

  Both kinds have their text in `letter`, copied from the mail they went
  as ("Old letters", below). A form letter also has, in `draft`, the form's text that was live
  when it was written. So its page shows what its writer changed, as the
  page of a letter through the letters inbox does.

- **PauseAI's letter** (`letters_from_pauseai`): one person's letter of a mailing
  (`mailings`), which may make an ask. A mailing was either copied from
  Airtable or written on the site.

  The letters sent before the site could send them were copied once from
  Airtable's Emails table. A copied letter has who it was to, when it went
  and whether it was personalised, and its text only if it was found in
  the mail ("Old letters", below). Each mailing in Airtable was a tick box,
  named by `mailings.airtable_field`, or with no box, the dates it was sent
  in (`airtable_sent_between`).

  A mailing written on the site (`lib/mailings/drafts.server.ts`) is a
  draft from the moment New mailing is pressed. A draft holds:
  - The politicians ticked for it on the politicians list, by ID
    (`StoredFilter`'s `picked`). That's a fixed list, which a later
    by-election doesn't change. When everyone a filter found was ticked, the
    draft also keeps that filter, the day and who it found, so the mailing
    can say who it's to as that group, plus or minus a few
    (`lib/mailings/picks.ts`). A draft made before ticks holds the list's
    filter instead, as its URL parameters, until its first tick.
  - The names last pasted for it with Paste names, as who each line found,
    by ID (`mailings.pasted`, `keepPasted`), for the list's Paste names tab.
    It's kept with the draft rather than in the list's URL, so a paste can
    be any length. Every line is looked for in one query.
  - Its letter, a document with merge fields and parts only some
    recipients get (`lib/mailings/doc.ts`).

  A draft is saved with a version number until it's scheduled. Scheduling
  fixes its recipients: each gets a scheduled PauseAI letter, which keeps
  the values its fields had. Those with no address, or a blocked one, are
  left out.

A letter's ask is its campaign's or its mailing's, never its own.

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
The same goes for every field: a mailing's `constituency` is its
politician's, and a broadcast's `mpConstituency` its reader's MP's.

A politician's fields are written once, with their labels and how each is
filled in (`lib/politicians/letter-fields.ts`), and each letter offers some
of them:

| Letter            | The politician's fields it offers               | As                            |
| ----------------- | ----------------------------------------------- | ----------------------------- |
| Mailing           | salutation, name, constituency, party and house | their own names               |
| Campaign's letter | the MP's salutation, name and constituency      | their own names               |
| Broadcast         | the reader's MP's name and constituency         | `mpName` and `mpConstituency` |

Where a letter names someone else too, the politician's name is labelled
as the MP's. The letters' own fields are beside them: a campaign's letter's
`sender`, and a broadcast's `BROADCAST_FIELDS` and links to write to the MP
(`MP_FIELDS`, `lib/broadcasts/broadcasts.ts`).

**Who a part is for.** A part of a letter goes only to those who meet its
condition, or with Except, to those who don't (`onlyFor` in
`lib/mailings/doc.ts`). A condition is a name. Who meets it isn't kept,
but worked out for every reader when the editor opens and when copies are
made, and each copy keeps what its reader met.

Where a politician stands on an ask is `<ask>:<level>`, a level being one
the politicians list's Ask filter offers: an answer, such as
`frontier-ai-letter:signed`; `replied`, any answer; `invited`, asked with no
answer yet; `asked`, everyone asked; or `never`, never asked. The editor's
menu sets them in under one another as the filter does, so someone who
signed meets `signed`, `replied` and `asked` (`standingConditions()`). In a
mailing the politician is the reader, in a campaign's letter the MP, and in
a broadcast the reader's MP. A broadcast's other conditions are its own,
each starting with a word no ask's slug can be (`NOT_ASK_SLUGS`): having a
field (`has:firstName`, and `has:mpName` for having an MP), having written
to their MP in a campaign (`wrote:<campaign>`), and going to an event
(`event:<id>`).

The menu's choices and words are the lists' filters' (`askChoices()`,
`broadcastParts()`), and so is the SQL that finds who meets what:
`standings()` (`lib/asks/invited.ts`) for where politicians stand on each
ask, and `GOING_TO` and `WROTE_IN` (`lib/supporters/records.server.ts`) for
what supporters did. The list's filter finds people with it, and a letter
reads each reader's with it, so the two can't disagree.

A part about a broadcast reader's MP never goes to a reader with no MP,
with Only or with Except (`bodyFor()`). Except is everyone with an MP whom
it doesn't find, and its box says so: "Only for those who have an MP, but
not…". Readers with no MP are reached with "Except those who have an MP".
A field about their MP can go in any part about their MP, or anywhere in a
broadcast whose filter finds only those with an MP, by the supporters
list's MP filter (`onlyWithMp()`). That a broadcast's audience all have one
today isn't enough: who it goes to is found again when it sends. A copy keeps
where its reader's MP stands only on the asks its words turn on.

Email your MP's form is told only the conditions an MP meets that a
published version of a campaign's letter has a part for
(`formConditions()`), so the site says no more of where an MP stands than a
letter does.

**A letter's history** is its events, shown on its page newest first,
each with what it recorded (`historyOf` and `LetterHistory` in
`app/(staff)/staff/_components/letters/LetterHistory.tsx`; how they're laid out
is in `docs/style-guide.md`, "A history").

### Letters through the letters inbox

Supporters' letters go to MPs from the letters inbox, a Gmail account used
for nothing else (`LETTERS_INBOX`, `lib/letters/letters-inbox.server.ts`). Each
side sees the other only as a proxy, a plus address on the inbox
(`proxies`, `lib/letters/proxies.server.ts`):

- the MP gets the letter from
  `"Jane Smith (via PauseAI)" <letters+jane.smith@…>`;
- the supporter gets the MP's replies from
  `"Meg Hillier MP (via PauseAI)" <letters+meg.hillier.mp@…>`.

The MP's office never sees the supporter's address. A supporter's proxy is
keyed by their email address, so it's the same in every letter, and it's
named from the name on their first letter. An MP's proxy is named the first
time they're written to, and kept.

- **Sending** (`app/api/email-your-mp/letters/mp-letters.server.ts`, `lib/letters/sending.server.ts`): a letter
  that passes the form's checks is kept, `queued`, and never deleted for
  failing to send. The request tries to send at once, in two steps:
  1. The letter, from the supporter's proxy to the MP alone.
  2. The supporter's copy, from their proxy to them, with Reply-To the MP's
     proxy and a line above the letter saying what it is. So Reply and
     Reply all reach only our proxies. The copy is addressed to the
     supporter, not Bcc'd, as Outlook more readily files as junk the mail
     its reader is only Bcc'd on.

  What can't go waits, with its reason: the letters inbox isn't connected,
  it's at its daily limit (1,950 of Google's 2,000, `LETTERS_DAILY_LIMIT`),
  Gmail failed, or the MP's address is blocked. The sent page says the
  letter will go. The `send-mailings` job, every 15 minutes, works through the queue:
  relays first, then letters, oldest first, then copies. One that can be
  sent waiting over three hours turns the "letters-queue" health check red.

  Each letter keeps the draft the form began with, rebuilt on the server
  (approximate if a deploy changed it since the form opened), and the share
  of its words that are the supporter's own. Its page shows only what they
  changed, with the paragraphs they left alone folded (`LetterChanges`).

- **Reading and relaying** (`lib/letters/letters-inbox-reading.server.ts`,
  `relays.server.ts`): `read-gmail`, every 5 minutes, reads the letters inbox, Spam
  included, as all of its mail is ours. What it relays:
  - A message from the MP's office (a parliament's domain, the address the
    letter went to, or one of the MP's linked addresses in the politician
    book, such as on a domain of their own) to the supporter's proxy goes to
    the supporter from the MP's proxy, in the thread of their copy.
  - A message from the supporter, to either proxy, goes to the MP from the
    supporter's proxy, naming the letter.
  - An automatic reply goes on either way too, keeping the marks that stop
    responders answering it.

  A relay is the same message, byte for byte, with only the headers ours
  (`relayMime`), and nobody the office copied in gets it. Only mail that
  Google found passes DMARC (or, with no policy, aligned SPF or DKIM, or
  DKIM by the domain's Google Workspace) is relayed. From an MP's own
  domain, DKIM by Caseworker MP, the casework service many offices send
  through, is enough too. That's read from the first `Authentication-Results` field in the
  message, which is Google's, each result from its own clause
  (`authenticated`): the fields below it, and much of what Google's own
  repeats, are the sender's to write.

  The letter a message is for is the first of these that gives one:
  1. the supporter's only letter to that MP;
  2. the letter the IDs it names belong to;
  3. the letter in its Gmail thread;
  4. a letter that a Case Ref in its subject was seen on;
  5. a letter whose subject is in its subject;
  6. the latest letter, as an uncertain match.

  Every message is kept whole (`letter_replies`, Netlify Blobs). Each relay
  is a row (`letter_relays`), recorded before it's sent, so a run that stops
  between the two is shown as uncertain rather than sent twice. A letter's
  relays are capped at 5 an hour and 20 a day (`RELAY_CAP`), so a loop of
  automatic replies stops.

  Each message is labelled in Gmail and archived, but for mail the read
  can't account for: an unknown proxy, a stranger, a forgery, one over the
  cap, or a bounce of nothing we sent or of an address our email didn't go
  to. That mail is labelled "Not
  understood" and left in the inbox. It's a problem of the run, which lists
  each message with a link to it in Gmail and emails staff once
  ("Notifications", below). Spam to no letter is only counted.

- **Bounces**: when the letter, or a relay to the MP, bounces hard, the
  site blocks the MP's address, emails staff ("Notifications", below), and tells
  the supporter, in our own words, in their copy's thread. Once staff
  unblock the address, or the MP's address changes, what bounced goes again
  and the supporter is told (`resendAfterFix`).

  That lasts a week (`RESEND_DAYS`), from when the letter was written, or
  the relay came. Past it, what bounced never goes again, whatever happens
  to the address, and the hourly run tells the supporter so, once
  (`tellOfNotResent`): a letter months old would otherwise go the day
  someone corrected an address.

  When the supporter's copy, or a relay to them, bounces, the site blocks
  their address and holds later relays to them, in case staff unblock it.
  A day on, if a relay is still held, the MP's office is told once that it
  can't be passed on, from the supporter's proxy in the thread of their
  reply (`lib/letters/held-replies.server.ts`).

  A soft bounce is only noted.

### How a copy went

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
  more than one applies, the first in this order wins: to check, held, to
  go, opted out, marked spam, error, didn't reach, not sent, answered, replied, read,
  held by Postmark, delivered, sent. So a reply to check is never hidden, and a letter that
  didn't go says so though its politician answered.
- **The colour says how it feels**: red bad, amber sad, green good, blue
  for staff to do, grey normal (`docs/style-guide.md`, "Status colours").
  A count's number is on its tags' colour, so pressing it lists tags all
  that colour.
- **The tag says why after a colon** where there's a why: "Not sent:
  consent ended", "Didn't reach: not on WhatsApp". The copy's own page
  keeps the whole story, with the provider's own words.
- **Delayed, by what.** A broadcast's held copy is delayed, its tag saying
  by what: WhatsApp turned it away for now, as the person has had too many
  marketing messages lately, and it's tried again a day later ("Delayed:
  WhatsApp limit"); Postmark soft-bounced it, and is trying again
  ("Delayed: soft bounce"); or Postmark took it and has said nothing of it
  for `SILENT_MINUTES` ("Delayed: Postmark silent"). One still delayed when
  its broadcast's `SENDING_DAYS` run out is an error, saying the same
  ("Error: WhatsApp limit"), as it never will arrive
  (`COPY_STATE` in `lib/broadcasts/pages.server.ts`).
- **Still to go, went and didn't go.** On its page, the counts fall in
  groups: a broadcast's still to go (to go, held), first, then those that
  went (sent, delivered, read, replied, answered, to check, opted out,
  marked spam), and those that didn't (error, didn't reach, not sent). A letter still to
  go is in no count. A count or group of none isn't shown. A list of many shows only the red, amber and
  blue counts, and folds the rest into how many are fine.
- **Expected isn't bad.** A copy not sent for a reason we knew before it
  went (an earlier opt-out, a blocked address, no address) is grey, not
  red. Red is for what this send itself broke or caused.

The states, their colours and their words are one set (`lib/letters/copy-states.ts`,
`mailingsCopy.copyStates`), and each copy's tag and the counts come from it
(`CopyStatus.tsx` and `CopyCounts.tsx` in
`app/(staff)/staff/_components/mailings/`). Each kind adds its own: a broadcast's
copies are delivered, read, opted out or to check, worked out in
`lib/broadcasts/pages.server.ts`; a letter is answered or marked spam, and a
mailing's letter is to check while a reply to it waits for staff
(`replyToCheck`, below). A campaign's letter has no "to check", as the
supporter who wrote it answers their MP. A letter's
state is worked out twice, in TypeScript for its tag wherever it's shown
(`letterState`) and in SQL for counting and listing by state
(`letterStateSql`), and a test checks they agree for every status.

Gmail refusing a mailing's letter keeps no reason, so its tag says Gmail
refused it, and not Gmail's own words, as a broadcast's page can.

### Broadcasts to supporters

A broadcast is an email or a text to many supporters at once, and each
supporter's copy of it is a message (`broadcast_messages`). A broadcast is a
row of `mailings` with the audience `supporters`. To staff it's apart from a
mailing, in its own place: Broadcasts, at `/staff/supporters/broadcasts`, under
Supporters. Mailings to politicians are in Politicians, a part of their
own, so their pages, actions and the `send-mailings` job all leave
broadcasts out.

- **Channel and topic.** A broadcast has one channel and one topic, which
  together are its Consent: one topic, answered yes (`broadcastTerms` in
  `lib/broadcasts/broadcasts.ts`). "Not sure" isn't enough. One more choice goes to
  the newsletter's and events' yeses both ("Newsletter or events only",
  `alsoEvents`), as only an event invitation suits both: it can't be
  scheduled until staff tick that it's about our events. A draft is made in two
  ways:
  - New broadcast (`/staff/supporters/broadcasts/new`) is the writer with nothing in
    it yet but Said yes to. Choosing a Consent there makes the draft.
  - The supporters list's Broadcast button makes one too, when the list's
    Consent filter is answered yes.

  While a broadcast is a draft, the writer's Said yes to changes its
  Consent. It changes to the other channel only while the draft has no
  words of its own (`hasWords`), and that starts the draft afresh. Staff
  choose email or text, never the backend.

- **Who.** A broadcast goes to those the supporters list's filter finds. The
  filter is kept as its URL parameters, and there are no ticks. With no
  other filters, it's everyone who said yes. Narrow down, or Change who
  once it's narrowed, opens the list to choose for the draft. The Consent filter is locked there, as it's the
  draft's, and loading a saved filter keeps it.

  Scheduling doesn't fix who a broadcast goes to. Sending finds them when
  it starts: those the filter finds whom `contact_permissions` says yes
  for (`lib/broadcasts/recipients.server.ts`), with a row of
  `broadcast_messages` for each. Each person gets one copy, at the newest
  of their addresses or numbers that said yes: an email goes to the address
  we saw most recently, and a text to the number given most recently. So it reaches whoever the filters find
  then. Until it's sent, the list of broadcasts and the broadcast's page
  count who the filters find now.

- **An event message** is a broadcast under no consent: the last of the
  writer's lists, Going to events (`mailings.to_going`, with no topic;
  `toGoing` in `lib/broadcasts/broadcasts.ts`). It goes to everyone going
  to the events its Event filter names, approved and still on Luma's guest
  list, whatever lists they're on and whatever they've opted out of, as
  it's only about those events and so isn't marketing. With no event
  chosen it's to no one, and can't be scheduled. An event's staff page has
  a button that starts one to those going to it.
  - Who: one copy each, to the address of their Luma account, or for a
    text the number they gave as they registered, the newest registration
    first. A blocked address gets none.
  - Sending doesn't wait for CiviCRM or ask it who has stopped. Just before
    a copy goes, it's skipped if the address is blocked now, or the person
    is no longer going (`not-going`), as they cancelled or were declined.
  - Its foot names the events they're going to, each with its page on
    Luma, where cancelling stops these, as with Luma's own event emails.
    It has no unsubscribe link at its foot. It keeps a broadcast's
    one-click header, which a mail app's own Unsubscribe uses: that stops
    PauseAI UK Updates and leaves event messages coming, as a text's
    "stop" stops every text under a list.

- **A rolling broadcast** keeps adding people (`lib/broadcasts/rolling.ts`).
  Its When is one sentence: send it to each person so many days after
  something they did, until a day staff pick (`mailings.after_days`,
  `after_what`, and `ends_at`, the end of that day in London).
  - What it counts from is offered by its filters: when they signed up on
    Luma, for an event message or one with an Event filter, from their
    earliest sign-up for its events they're still going by; and when we
    first saw them, always.
  - It has no time of its own. It starts at the next sending run once it's
    scheduled, and goes then to everyone its filter finds who is past
    their days. Each run after, sending asks the filter again and adds
    those who have passed theirs since, so someone it doesn't find on
    their day gets it if it finds them later, before the end. Someone with
    a copy, whatever became of it, never gets another: a second reminder
    is a second broadcast with more days. One under a list adds people
    only with a CiviCRM pull in the last day, as starting one does.
  - At its end it's sent, with nothing left to go, or stopped, telling its
    watchers, with copies still to go. Change the times changes its days
    and its end while it runs. Copy broadcast keeps its days and what they
    count from, not its end.

- **Fields and parts.** The fields are First name and Name, which every
  reader can be given, as each has a fallback; and their MP's name and
  constituency, and a link to write to them in each campaign, which have
  none. The link opens the campaign's form with their name, the postcode
  that places them and the first line of their address filled in, each if
  known (`lib/broadcasts/write-links.server.ts`). The first line is the
  latest they gave with that postcode, on a form or to an event on Luma,
  as one given with another postcode is an address they've left. So a broadcast can be scheduled with a field some recipients lack,
  unlike a mailing to politicians, but for a field about their MP outside a
  part only those with an MP get. A part of an email can be only for, or
  for all but, those with an MP, those whose MP stands somewhere on an ask,
  those who wrote to their MP in a campaign, or those going to one of our
  events, past or to come (`broadcastParts()`; "Who a part is for", above).
  The preview has a button for each condition the words use, and for
  having an MP where a part is about their MP.
- **A text's words** are its WhatsApp template's: the broadcast has none of
  its own, and points at its template (`whatsapp_templates`). A template is
  what staff name and pick. It has one variant, for everyone; or, with a
  condition, a conditional variant for those who meet it and a default one
  for everyone else (`whatsapp_template_variants`). A variant is what
  WhatsApp has: its words, the kind of header it has (none, a place or a
  picture), its buttons, and how it stands there, a draft till it's sent.
  Two templates can share a variant, as a template made from an approved
  one's words keeps the variants it hasn't changed. What each variant's
  header shows in one broadcast, a place or a picture, is the broadcast's
  own (`broadcast_headers`), as each send gives it. A template whose
  variants WhatsApp has all approved can be chosen in the writer, and is
  read-only there. Other words are a template still being written. The
  writer keeps only what's written, and a save works out which variant each
  one's words are (`saveBroadcastDraft`): words an approved variant has,
  with its header kind and buttons, are that variant, so they never go for
  approval twice. Staff send new words for approval from the foot of the
  writer, each variant that's a draft or that WhatsApp rejected. Until
  WhatsApp decides, they can't be changed, only withdrawn; the text can be
  scheduled meanwhile, and goes once they're approved. When words are sent
  for approval, and when WhatsApp decides, a notification about its template
  says so, with the words, on Broadcasts and by email to the watchers of
  each broadcast on it ("Notifications"). A variant has no parts
  that only some people get, as its words are the same for everyone who
  gets it. New words go to
  WhatsApp (`createTemplate`) as a marketing template in British English,
  named by its name and ID in WhatsApp's lower case (`meta_name`), each
  field a named parameter (`{{first_name}}`) with an example, and the
  footer every text has, "Reply STOP to stop these texts"
  (`TEMPLATE_FOOTER`), so any template can go under any topics. If
  WhatsApp doesn't take them, the
  draft is as it was, and says so. Withdrawn, they're deleted there too, and
  are a draft again.
  WhatsApp's decision comes by its webhook, and each run of the sending asks
  it too while a template waits or a text is to go, in case a webhook went
  astray (`lib/broadcasts/whatsapp-templates.server.ts`). A rejection is put in plain
  words with what to do. Once approved, WhatsApp can pause or disable a
  template for its quality, which stops every text on it (`wait_reason`
  `template`), and approve it again.
- **Sending** (`lib/broadcasts/sending.server.ts`). The 15-minute
  `send-mailings` run starts each broadcast that's due, as it does
  mailings: a copy for each it goes to then, once to each
  address, with the topics whose yes it goes under and the Message-ID it
  goes with. A few copies are taken at a time, as `sending`, and checked
  just before they go: one whose answer is now no is skipped with why, and
  every address is checked with CiviCRM's `checkSuppression`, which drops
  anyone PauseAI mustn't bulk email ("Opt-outs", below), but for "No bulk
  emails" lifted on the contact preferences page and not yet sent to
  CiviCRM, which skips the copy without an opt-out. An address CiviCRM
  answers `unchecked` for, as it does for one that isn't a UK contact's
  until Global lets the check answer for everyone, follows our own records
  and goes. CiviCRM answers for every address it's asked about, so an
  answer that leaves one out is CiviCRM not answering ("Waiting for
  CiviCRM", below). Each copy is then marked as handed to its channel
  (`handed_at`) and goes, an email with
  its unsubscribe link token made then, only its hash kept; those a run has
  no time left for are put back, as are the rest when the channel answers that
  it can't send for now. Some of those pass by themselves: Gmail or
  Postmark busy, down, or at a limit or quota (`REFUSED_FOR_NOW` in
  `lib/email/email.server.ts`), as Gmail's daily sending limit, which can last
  most of a day; WhatsApp too fast, our number limited, the template
  paused, or WhatsApp unavailable (`WHATSAPP_ERRORS.later`). Others last
  till someone fixes the account (`fixNeeded`): its credentials refused or
  Gmail's access revoked, WhatsApp's token expired or the template disabled
  (`WHATSAPP_ERRORS.fix`). A copy its channel refuses for itself
  is failed alone, as is one whose send broke off with no answer, kept as
  never finished as it may have gone, and the rest go on. Once the channel
  can't send for now, or two copies fail in a row, no more of the broadcast
  goes for 25 minutes (`REST_MINUTES`, from `mailings.try_failed_at`),
  however often the sending is called, and its page says till when. The
  count of failed tries in a row (`mailings.failed_in_a_row`), the
  channel's refusals that need fixing among them, runs across rests and
  runs, and starts again when a copy goes; at five (`FAILURES_TO_STOP`) the
  broadcast stops, so whatever fails every copy fails five people, not
  everyone, and an account refused for good stops it within a couple of
  hours rather than stalling it for days. A "not now" that passes by itself
  never counts: the broadcast rests through it as long as it lasts, within
  its seven days, and goes on after. Once it has sent nothing for six hours
  that way (`mailings.held_back_since`), its watchers are told, once
  (`held_back_told`), with what the channel last said. Resume ends a rest
  and the count. A
  copy a stopped run left `sending` for
  half an hour is failed, not sent again, if it had been handed to its
  channel, as it may have gone; one the run had only taken never went, so
  it's put back to go. While copies
  are left, the background function calls again as it does for letters ("Mailings
  to politicians"). Each channel has a sender, and one loop sends by either.
- **What sends a text**: WhatsApp's Cloud API
  (`lib/server/outside-services/whatsapp.server.ts`), from our number, read from
  the WhatsApp account, where its keys are set: on the live site alone, and
  a fixture build's fake (`lib/broadcasts/channels.server.ts`). Anywhere
  else nothing sends a text, so scheduling one is refused and the pages say
  so. A copy is the variant the person gets, its fields filled in for them.
  Before a copy goes, its number is checked with CiviCRM's
  `checkSuppression`, and one with "Do not SMS" is skipped, as is a number
  WhatsApp couldn't deliver to in the last two months (`whatsapp_unreachable`,
  `lib/broadcasts/unreachable.server.ts`). WhatsApp's error for that means
  the number isn't on WhatsApp, or the person hasn't accepted its latest
  terms, or their app is too old, without saying which, so after two months
  the next text tries the number again. Staff see these numbers, and can
  unblock one, with the blocked email addresses ("Email", below). A copy skipped
  as `bad-number` had a number not in international format, which CiviCRM's
  check refuses; no copy can have one now ("Phone numbers", below). Texts go to as
  many people a day as Meta's messaging limit for our business allows
  (`whatsapp_business_manager_messaging_limit`, read from our number), 250
  to start with, or 250 if Meta doesn't say: the rest wait for the next day.
  Meta doesn't say how much of the limit is used, so the site counts those
  it texted in the last day, as nothing else sends from our number. The
  writer says how many more people it can text today and how many days the
  text would take, and one that would take more than seven can't be
  scheduled (`too-slow`). WhatsApp's answer to a send, or its webhook later, can
  refuse a copy: as the number isn't on WhatsApp, which skips it from then
  on; as the person stopped marketing messages, a stop ("Opt-outs"); or as
  they've had enough marketing messages lately, when it's held a day
  (`not_before`).
- **What sends an email** (`mailings.send_by`; `BROADCAST_SEND_BY` in
  `lib/broadcasts/broadcasts.ts`). An email is always from `hello@pauseai.uk`
  (`BROADCAST_SENDER`), where its replies are read. It goes by one of the
  channels mailings go by (`lib/mailings/channels.server.ts`), through
  `send()`, to its supporter by name, or to their address alone if they
  have none, with its files, its unsubscribe link at its foot and in its
  `List-Unsubscribe` and `List-Unsubscribe-Post` headers:
  - **Gmail**, `hello@`'s own connected Gmail, 46 a minute
    (`GMAIL_SEND_GAP_MS`), up to the
    account's daily limit (`GMAIL_DAILY_LIMIT`, 1,800, which leaves room
    under Google's 2,000 for answers to replies). At the limit the rest wait,
    and go over the following days; the broadcast's page says how far it's
    got. The writer says how many more `hello@` can send today and how many
    days the email would take, and one that would take more than seven
    (`SENDING_DAYS`) can't be scheduled (`too-slow`), nor one while `hello@`'s Gmail isn't
    connected. Its bounces are read from the mailbox, as a mailing's are.
  - **Postmark**'s broadcast stream, apart from the site's transactional
    mail, 180ms apart: 20,000 an hour sending without a break, which
    Postmark asks a new broadcast stream not to go over, and about 16,000
    an hour as the sending runs, with no daily limit. A new email goes by it unless its writer
    chooses Gmail (`DEFAULT_SEND_BY`). The stream manages no unsubscribes
    of its own, so it adds no `List-Unsubscribe` headers and keeps no list:
    each copy's own link and headers, and the check before each send, are
    all there is.

  The writer's Send test sends a made-up recipient's copy to the address
  staff give, by the same backend, built as a real copy is
  (`lib/broadcasts/email-message.server.ts`), but its links change nothing:
  its foot links to the contact preferences page itself, and its
  `List-Unsubscribe` to a token that's no copy's.

- **Waiting for CiviCRM.** Nothing goes unchecked. A broadcast
  waits while no CiviCRM pull has completed for a day, or CiviCRM doesn't
  answer its check; a notification tells its watchers, once, with what
  CiviCRM's check said as it failed (`wait_failure`),
  and its page says since when and why, what the check last said, and when it stops if
  CiviCRM doesn't come back: three days on, or sooner if its seven run out
  first (`waitEndsAt`). It goes by itself
  when it can. A scheduled one's page says quietly when it would stop.
- **Pauses.** A broadcast that's sending, or past its time, with nothing
  going out for now is paused, for the first of these that applies
  (`sendingPause` in `lib/broadcasts/broadcasts.ts`): it waits for
  CiviCRM; it rests after its sends failed; all it has left are texts
  WhatsApp held, till the first is tried again; or what sends it can send
  no more today. The list of broadcasts and a broadcast's own page say it
  from the same pause (`BroadcastSummary.pause`), the same way: in the
  list, in place of "Sending now", that it's waiting, over what for or
  till when, as the sending's next run after then; on both, its bar grey
  and saying so; on its page, an amber strip with a clock saying it in
  full. While any copy can go, one sending isn't paused, whatever is held.
- **Stopping.** A broadcast that has waited for CiviCRM for three days
  (`WAIT_DAYS`), from when it first couldn't go, whether at its time or
  days into sending, or one still sending, at a day's limit of emails, seven
  days after its time (`SENDING_DAYS`, both in `lib/broadcasts/days.ts`, which the
  pages' words take their numbers from), stops: its copies not yet gone
  are cancelled, and a notification tells its watchers why and how many it
  didn't reach (`wait_reason`: `civicrm`,
  `pull` or `limit`). Its seven days are the most it has, waiting or not:
  one still waiting for CiviCRM when they run out stops then, saying so
  (`late`), not that it was too large. A text stops too when WhatsApp
  pauses or disables its template (`template`), and any broadcast when its
  copies keep failing (`failing`, above). Resume sending, on its page, sets it going again
  (`resumeBroadcast`): its cancelled copies are to go again, or one that
  never started is scheduled again, from now, so it has its days again.
  One that stopped as its copies kept failing sends again those its channel
  refused too (`SEND_AGAIN`), but never one whose send broke off, which may
  have gone, nor one that bounced; the email saying it stopped counts them
  among those it didn't reach. Those go after the ones never tried, so the
  copies likeliest to fail again can't stop it before the rest have gone.
- **What Postmark reports**, of a copy it sent. Its delivery webhook marks a copy delivered;
  a hard bounce marks it failed and blocks the address; a soft bounce goes
  in its history, as Postmark tries it again; a spam complaint is
  an opt-out of every bulk email (`lib/broadcasts/bounces.server.ts`, and
  `optOutOnComplaint` in `lib/supporters/opt-outs.server.ts`). Postmark
  can take a copy, answering with its ID, and then say nothing more of it
  for hours, holding it. A copy soft-bounced, or that it has said nothing
  of for `SILENT_MINUTES`, is delayed, counted as still to go, until
  Postmark says more or its broadcast's `SENDING_DAYS` run out ("How a copy
  went", above). Neither stops a broadcast: it's sent once every copy has
  gone to Postmark, as stopping can't help those Postmark already has.
  While any are delayed, though, staff see it as sending, waiting on them,
  with no Stop sending, in the list and on its page (the `delayed` pause,
  `sendingPause` in `lib/broadcasts/broadcasts.ts`). Its state stays sent,
  so nothing has to finish it: once they arrive or turn to errors, it's
  shown as sent.
  Gmail says nothing of what arrives, so a copy by Gmail is never delayed
  for silence, though one is for a "delivery delayed" notice, which the
  job that reads Gmail counts as a soft bounce.
- **What WhatsApp reports**, by its webhook, `/api/whatsapp`, signed with
  the Meta app's secret (`lib/broadcasts/whatsapp-webhooks.server.ts`): each text
  delivered, read or failed; a message to us, which answers the text it
  quotes or reacts to, or else the newest sent to that number, and is kept as a reply,
  or is a stop of the topics that text went under if it says "stop" or
  "unsubscribe", in any case, which the site answers once, in the day
  WhatsApp takes words of ours: what it stopped, and a link to the contact
  preferences page for the number; or,
  answering no text, becomes a chat in the waiting room; a stop or
  resume in WhatsApp's own setting for marketing messages; what it
  decided of a template, or its category; and anything about our number's
  quality or limit, a template's quality or our account, emailed to
  whoever deals with broadcasts. Each is applied once, however often it's sent.
- **Replies** (`lib/broadcasts/replies.server.ts`). The read of each
  connected Gmail matches a reply to its copy by the Message-ID it went
  with, before anything else in the mailbox sees it, and keeps it whole
  (`broadcast_replies`, the message in Netlify Blobs). A person's reply
  waits for staff, who record it as an opt-out or as nothing to do. The
  opt-out is of what the email's unsubscribe link stops (PauseAI UK
  Updates for either Updates list, which leaves them on our Luma calendar)
  or of every bulk email, which takes them off it; for a text's, of what
  it went under or of every text;
  an automatic one never waits. A reply to a text is its words, as
  WhatsApp's webhook gives them. One that's more than words has its kind
  too (`broadcast_replies.kind`, WhatsApp's name for it, or `voice` for a
  voice note; `messageWords` in `lib/broadcasts/whatsapp-messages.ts`), and
  whatever words it came with: a photo's, video's or document's caption, a
  place's name, address and a link to a map, a contact card's name,
  numbers and addresses. Its files aren't fetched, so its bubble says
  what it was, and that the site can't show it. A reaction is a reply as
  any other, its words its emoji, to the message of ours WhatsApp names
  (`reaction_to`): the text, or our answer, whose start its bubble quotes.
  One taken back, or with another put in its place, is marked removed
  (`removed_at`) and stays in the thread. The broadcast's page counts replies, and those to look at in
  amber, which come first among its recipients; a notification counts
  how many wait (`lib/broadcasts/reply-notifications.server.ts`). A message from the mailbox's own address in the thread is an
  answer of ours sent from its Gmail, and isn't kept as a reply.
- **Replies waiting** (`lib/broadcasts/reply-notifications.server.ts`).
  Each broadcast with replies waiting for staff, by email or text, has a
  notification counting the people who sent them, as its Replies to check
  tab does, emailed to the broadcast's watchers and
  whoever deals with broadcasts when the first waits, as WhatsApp takes words of
  ours only within a day of the person's message.
- **Answers** (`lib/broadcasts/answers.server.ts`). Staff answer a reply on
  its Thread page: Reply, first of its buttons, opens a draft after it,
  which Send reply or Cmd+Enter (Ctrl+Enter off a Mac) sends. It goes by Gmail
  from the mailbox the reply came to, as the broadcast's name, in the
  reply's Gmail thread, with In-Reply-To and References naming the reply and
  our email (purpose `broadcast-answer`), so it's in that mailbox's Sent and
  the person's conversation. It's kept (`broadcast_answers`) with who sent
  it, recorded as sending before it goes and sent after, once for each
  draft, so pressing Send twice sends it once; one that fails is forgotten,
  so it can be sent again. Sending one settles the reply as `answered`,
  unless it's an opt-out, and an answered reply can still be recorded as
  one. Reading the mailbox skips our answer, as an email we sent
  (`email_sends`), and a reply to it joins the same copy, by its
  Message-ID. It's transactional, as it answers what the person wrote. An
  answer to a reply to a text goes by WhatsApp, as words of our own, which
  it takes only within a day of their message; after that the thread says
  so, and there's no Reply.
- **A message's page**, Thread (`/staff/supporters/broadcasts/<id>/<copy>`), shows one
  person's copy as they got it, and when it was sent, delivered and read,
  with each reply under it and its buttons, our answers, and who dealt with
  each.

### Mailings to politicians

A mailing written on the site goes from a staff member's own Gmail, one
letter at a time, as if they'd written each. It has no unsubscribe link and
no consent check, as it's to public figures in their public role.

Each staff member connects their own Gmail on their page (`/staff/me`,
`lib/email/gmail-accounts.server.ts`). A mailing's Sent from links there while
their Gmail isn't connected. Once a Gmail is connected, any staff member can
send a mailing from it. The Google Cloud project's consent screen is
Internal, so only accounts in PauseAI's Google Workspace, pauseai.info's as
well as pauseai.uk's, can grant access, and the site takes only the
logged-in staff member's own address. The refresh token is kept encrypted
(`GMAIL_TOKEN_KEY`), and deleted on disconnecting.

- **From name.** A mailing goes in a name of its own. With none, it goes in
  the name the Gmail sends as (the name of its primary "Send mail as"
  address), which Sent from shows until the field is edited. A mailing
  always goes from the account's own address. Gmail can send as an
  account's other "Send mail as" addresses too, but the API can't tell a
  Google Group's address from an alias, and replies to a Group's address
  don't reach the mailbox the site reads.
- **Scheduling** needs the Gmail the mailing is from to be connected, and
  no more recipients than one account sends in a day. The site sends at
  most 1,800 a day from an account, counting every mailing
  (`GMAIL_DAILY_LIMIT`). That's under Gmail's 2,000, so the person's own
  email still goes.
- **Sending** (`lib/mailings/sending.server.ts`): the `send-mailings`
  job, at 3, 18, 33 and 48 minutes past every hour, starts each scheduled
  mailing that's due, all night too. A mailing's time is one of those
  runs, chosen by its hour and minutes (`SENDING` in `lib/staff-time.ts`),
  between 06:00 and midnight in London; one due at another time goes on
  the next run.

  Then the job sends the mailings' letters at Gmail's pace, 46 a minute (`GMAIL_SEND_GAP_MS`),
  marking each as it goes. A call to the site has 30 seconds, so while
  letters are left the background function that runs the job calls the
  site again and again, for up to 12 minutes. The next run takes up the rest.

  Each letter is checked just before it goes. One to a politician who is
  out of office, or whose address has been blocked since, is skipped, and
  the letter says why. The letters from an account that's at its limit, no
  longer connected, or that Gmail answers can't send for now, wait for the
  next run. One Gmail refuses is not sent. One that went but couldn't be
  marked sent is left `sending`, and marked uncertain after 15 minutes, for
  a person to check, rather than sent twice; so is a letter from the
  letters inbox.

- **A run that stops while sending** (`uncertainLetters` in
  `lib/letters/sending.server.ts`): a letter (of a mailing or from the
  letters inbox) or a supporter's copy is marked sending when a run takes
  it (`taken_at`, `copy_taken_at`), and sent once it has gone. A run that
  stops between the two leaves it sending. At the start of the next
  `send-mailings` run, one left sending for 15 minutes is marked
  `uncertain`, as relays are, and its history says to whom it may have
  gone. It isn't sent again, as it may have gone: a person checks. A mailing
  doesn't wait for an uncertain letter, so it finishes, and its page shows
  the letter in red.
- **Message-IDs.** Every letter of a mailing goes with a Message-ID of ours,
  whichever backend sends it, so a reply is matched by the IDs it names.
  Gmail can send a letter with a Message-ID of its own instead
  (`…@mail.gmail.com`). So after sending, the site asks Gmail which one the
  letter went with, and keeps that (`email_sends.rfc_message_id`). The
  letter's own copy in Sent is also known by Gmail's ID for it, and a bounce
  that names no letter we know is matched by the Gmail thread it's in.
  `send()` takes a backend: Postmark, or a connected Gmail.
- **Reading** (`lib/jobs/gmail-reading.server.ts`): the `read-gmail` job, every
  5 minutes, lists each mailbox's new messages since the last `historyId`,
  and fetches only their reply headers. It fetches whole only the messages
  in our letters' threads, and bounces. What it does with each:
  - A bounce, from mailer-daemon or postmaster, is recorded as Postmark's
    are, marked found in Gmail. A bounce from another server may not be in
    the thread, so the last three days' bounces are searched for too.
    Anyone can write to a mailbox as mailer-daemon, and a recorded bounce
    blocks its address. So a bounce is recorded only for an address we sent
    the email it names, or one in its Gmail thread; any other address it
    names is left alone.
  - An automatic reply is an event on the letter.
  - Any other message in the thread, the politician's reply or our answer,
    is kept whole, gzipped, in Netlify Blobs, with a row in
    `letter_replies`. The backup Worker copies them (`backup/README.md`).
    A copy of a message the letter already has, by its Message-ID, read
    from another mailbox, isn't kept again.
  - An email a politician starts afresh, answering no letter, is a one-off.

  A Gmail thread is in one place. Once a message of it is on a letter, every
  other message in it is the letter's too, whoever wrote it, and any kept as
  a one-off email moves onto the letter (`claimOneOffs`,
  `lib/letters/replies.server.ts`). Moving a message adds nothing to the
  letter's history, but for an automatic reply's event.

  Each run is in the import log, with what it found in each account, and
  staff can run it from its page under Scheduled jobs.

- **Threads.** Each PauseAI letter has a page with its whole thread
  (`/staff/politicians/mailings/<id>/letters/<letter>`), reached from the politician's
  history and the mailing's recipients.
- **Replies to check** (`lib/mailings/replies.server.ts`). A reply from the
  politician's side, not automatic, waits for staff, and its letter is "to
  check" (`replyToCheck` in `lib/letters/copy-states.ts`), until something
  at or after it in the thread deals with it: a message of ours, sent from
  the letter's page or written in the mailbox's Gmail and read from there;
  Nothing to do, pressed on it or a later reply (`letter_replies.dealt_by`);
  or a staff member setting the politician's answer to the mailing's ask
  since it came. An import setting the answer names no staff member, so
  doesn't count. It's worked out each time rather than kept, but for
  Nothing to do. The mailing's page counts and lists the letters to check,
  and the staff home says how many replies wait, a line a mailing.

  On the letter's page, the latest reply waiting has the buttons. Reply
  opens a draft at the foot of the thread (`AnswerableReply`, as a
  broadcast's Thread has), which goes by Gmail from the mailbox the reply
  came to, as the mailing's From name, in the reply's Gmail thread, naming
  the reply and our letter (purpose `mailing-answer`). It's sent once for
  each draft (`letter_answers`, with who sent it), and kept on the letter at
  once, as reading the mailbox skips what the site sent. Only the policy
  team's shared mailbox (`POLICY_INBOX`) can be answered from by any staff
  member; a reply that came to a person's own mailbox has Reply only for
  them, and for anyone else a line saying so. A letter whose text the page
  doesn't have, one copied from Airtable, has Copy Gmail search in its
  place (`lib/letters/links.ts`): a search for the letter by its
  Message-ID, to paste into Gmail wherever the mailbox it went from can be
  seen, a delegate's view included. It's a search because Gmail has no
  link into a delegated mailbox. A supporter's letter's page has the same. For a letter
  sent through the letters inbox, the search is for that inbox. For an
  older one, it's for the mailbox its sent email was found in, or else for
  its copy in `POLICY_INBOX`.

### Old letters

The letters written before the site could send them were read once from
Joseph's and policy@'s mail, so each one's text, diff and replies show on its
page. What was read was joined to the letters copied from Airtable, or added
as letters of mailings made for it, each with a key in `old_letters_key`
(DeepMind's sends, the documentary's, and others). Replies were kept on their
letters, and the rest as one-off emails.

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
  Joseph's personal Gmail, which the site can't read. Their template is the "join
  40" mailing's, and each letter's own paragraph is that of the person's latest
  letter before it. The mailing is marked `imported_text_approximate`, and a
  letter's page says it's not exactly what they received. The one such email found
  matches that. Replies quoting others say "join 40" until 7 August and "join 50"
  from the 8th, so a letter's number goes by its date. The mailing says it's from
  Joseph, with no address.

## One-off emails

Threads with a politician that aren't a letter of a campaign or mailing: Joseph's
own emails, a volunteer copying policy@, an MP writing to us.
`lib/letters/one-off-emails.server.ts` keeps each message whole, in Netlify Blobs with a
row in `one_off_messages`, in its thread (`one_off_threads`). Staff read them, and
can't change them, on Correspondence (`/staff/politicians/correspondence`), in the navigation under
Politicians, and on the politician's and the supporter's pages. On Correspondence,
staff without `supporters` don't see supporters' letters or a thread with someone
else in it.

- **What counts** (`lib/letters/one-off.ts`): a message counts if it has:
  - an address a politician has or has had (past ones come from the audit log);
  - an address on a politician's own domain; or
  - an address on a parliament's domain.

  Whose it is, the politicians a thread shows under, goes by the politician book
  (`lib/letters/book.server.ts`). An address is a politician's if it's:
  - their email, or one they had;
  - one in `politician_addresses`: listed for them by their body, added by
    staff (such as a personal Gmail), or their office's;
  - on a domain of their own (`politician_domains`); or
  - a parliament address in one of the forms their name or seat makes
    (`addressForms`): `meg.hillier.mp@`, `meghilliermp@`, `officeofmeghillier@`,
    `meg.hillier.casework@`, `mel.stride.centraldevon@`, `romford.mp@`,
    `kate.forbes.msp@`, and plain `first.last@` at the Senedd and the Northern
    Ireland Assembly. At parliament.uk and parliament.scot a name needs its mark,
    as staff have `first.last@` too. A form two politicians make is no one's.

  Each body's nightly import saves each address it lists for a member, but one
  two members list, and each domain it lists, if only one politician has it and
  it isn't shared: a party's, social media's, a mail provider's or the public
  sector's, whatever its ending. An address the body stops listing stays, as a
  past one. Its last step is relinking (below).

  An office's address is a parliament address that's no politician's but reads
  as a person's own (`first.last@`), seen only in threads with one politician,
  such as their caseworker's. Relinking works these out again each time, by the
  book without them.

- **Relinking** (`lib/letters/one-off-relink.server.ts`) works out every thread's
  politicians afresh from its messages' addresses, the addresses and names they
  quote, and the book as it is, and whether it has someone else in it. It runs
  at the end of each body's import (and its button), and when staff add or
  remove an address, or set a politician's email. A message's quotes are stored as it's kept (`quoted_addresses`,
  `quoted_names`); for one kept before, relinking reads them from its blob, as
  many as it can in its time, and a thread with any still unread loses no one.
  Outlook quotes a colleague in Parliament by name alone ("HILLIER, Meg"), so a
  quoted name with no address links the politician it names. A thread through
  the House of Lords' shared inbox, which the House forwards to the Lord its
  subject names ("For Baroness Verma: …"), links that Lord, when the name is
  one sitting Lord's, with or without their territorial part (`lordFor`,
  `lordNamed` in `lib/letters/one-off.ts`); a name that's no one's, or more than one
  Lord's, links no one.

- **Aliases.** A politician's email, in the band at the top of their page,
  opens a bubble of every other address and domain that's theirs and where each
  came from, with the forms their name and seat make, those staff added last.
  A Lord's own email is set there too. Staff add an address there by hand: it's logged and every thread relinked at once. The next regular read of
  Gmail searches policy@ and joseph@ for it (up to 50 messages each) and keeps
  what it would have kept, as it passed over that mail before the address was
  known (`searched_at`). That's done at the start of the read, before the
  mailboxes, which can take most of a minute, and not while staff wait, so
  Gmail's limit a minute can't cut it short: if Gmail refuses, or its few
  seconds run out, the search carries on next time. Staff can remove an address
  they added, or one guessed to be their office's, which is then kept as
  `rejected` so it isn't guessed again; either way, the threads it alone linked
  lose them.

- **Forwards.** A forward is shown as the messages it carries, each rebuilt from
  its quoted headers and marked so, oldest first, before the forward's own note
  (`lib/email-parsing/forwards.ts`). One the thread holds whole isn't rebuilt.
  This is worked out as the page is shown, from the kept message, so every
  forward gets better as the parser does.

  A message is kept once, by its Message-ID, and threaded across mailboxes by
  In-Reply-To and References, as each mailbox has its own Gmail thread IDs. A
  thread that counts is kept whole, within the mailbox it was found in: what came
  before the message that counts and what comes after, whoever wrote it. A message
  in a letter's thread is the letter's instead ("Mailings to politicians", above).
  A message we sent, Postmark's included, isn't kept.

- **Quotes.** The From, Sent, To and Cc of a forwarded or quoted message also say
  a thread is with a politician. Volunteers forward their emails to us, so policy@
  and the group's archive, which are shared mail, are searched this way. Joseph's
  other mail isn't. It's found by its headers alone, so that the rest of his mail,
  apart from the threads found, stays private.
- **New threads.** The regular read keeps policy@'s and joseph@'s threads by the
  same rule (`keepsPoliticianThreads`). With each message it keeps, it fetches the
  rest of the Gmail thread. `/staff/me` says so once those mailboxes are connected.
  Everyone else copies policy@ into their own emails with politicians.
- **Mail that matches nothing,** in policy@ and the group's archive, isn't kept
  unless its thread comes to be kept. Only its Gmail ID is (`unmatched_mail`). The
  site counts it into a notification, news on Correspondence, and uses the ID to
  read the message's sender and subject again from Gmail as the notification's
  email is sent, listing the oldest 100 and saying how many more there are
  ("Notifications").
- **Who sees what.** Staff without `supporters` see the name and text of a thread
  only if everyone on it, its senders and its To and Cc, is a politician, on a
  parliament's domain, or at PauseAI (`threadsWithSomeoneElse()`). Anyone else on
  a thread hides it from them.

## Form entries

One person filling in one of our forms once (`form_entries`): their name,
email, the first line of their address (`address_first_line`), city and
postcode as they gave them, their phone number in
international format ("Phone numbers", below), whether they said yes to
hearing from us (`contact_consent`), where they came from (`utm_source`)
and when. `form` says which form:

- `email-your-mp`;
- a march's sign-up, named for its month (`march-2026-11`, `march-2027-04`);
- a conference's sign-up, named for the conference (`pausecon-london-2027`;
  "Conferences", below);
- `paper-signup` ("Paper sign-ups", below);
- `whatsapp-community` ("WhatsApp groups", below);
- `whatsapp-join` ("The waiting room", below);
- `web-form`, pauseai.info's old letter form, and `web-form-before-box`,
  its letters from before it had a consent box, 23 September 2026.

An entry has an email, a number or both. One with no email is linked to
its supporter by its number: a WhatsApp member's, and one let in from the
waiting room who gave no email.
What only some forms make hangs off the entry, one to one. A letter's sender,
for one, is the entry its `letters_from_supporters` row points at.

Each form's code decides what makes an entry a yes. On Email your MP and a
march's sign-up it's a box, and a box left unticked is a no. A paper
sign-up, the waiting room and an upload of the WhatsApp community have no
box: signing up is the yes. So was writing a letter on pauseai.info's form
before it had a box.

What a yes then means is the form's row of `forms`, one row a form, which
the consent rules read ("Whether we'd contact someone", below), so they
name no form:

- `yes_email` and `yes_text`: whether a yes covers PauseAI UK Updates by
  email, to the entry's email, and by text, to its number. A form that asks
  nothing about hearing from us has neither, and its entries give no
  answer;
- `number_gives_event_texts`: whether a number given on it is a yes to
  texts about events, whatever the entry said to Updates. April 2027's
  march asks for it "for text updates about events", and so does PauseCon
  London 2027's form, which requires it;
- `stop_always_wins`: whether an opt-out of Updates texts beats its yes,
  however old the opt-out. The WhatsApp community's uploads aren't dated
  when their members joined.

A form whose questions change, so that a yes means something else, becomes
a new form, as each march's sign-up is its own, and its old entries keep
what they meant.

A new form needs:

- a row of `forms`, added by a migration;
- an entry in `FORMS` (`lib/supporters/forms.ts`): its name for staff and
  every phrase that mentions it, which the lists of forms and of their
  words are made from. Two of them are a yes on it in its own words, for
  staff ("Ticked the box on the march sign-up") and for the person ("you
  ticked the box when you signed up for the March Against AI Extinction"):
  every form's yes has the one reason, `asked`, and the pages word it by
  its form. `netlify/database/check-constraints.test.ts` fails
  while a form is in one and not the other;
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
flyering, which staff import at `/staff/supporters/import-sign-ups`. The file itself
isn't kept: the page reads it in the browser, and sends it to the server only to
preview and import it. Each import is a row of `signup_uploads`: the file's name,
the date collected, where collected (`note`), the event, and how many it imported
and held back. `signup_upload_entries` ties each entry to its import, with what
the import did for that person as it did it:

- whether it made a new entry or found one already there;
- how they were already a supporter;
- whether they were already going, or what Luma said.

The import's where collected is the entry's line in a supporter's history, and
the import's own page is under Past imports.

`lib/supporters/signup-csv.ts` reads the file. It's liberal about separators, encodings,
how a heading is spelt and ways of saying yes, and about nothing else. A column
whose heading isn't on its list is ignored, so a doubt in a file is settled
before it's imported. A row is held back, with nothing kept, if it has:

- no name;
- a bad email or phone;
- a yes or no the reading can't make out;
- a blocked email;
- an email that's on another row of the file.

The entry is dated midday on the date collected. That date is also what makes an
import safe to repeat: an email with a paper entry of that date gets no other.
Every entry has its box ticked, as signing the paper form is joining the mailing
list. So it's a yes to the newsletter by email, and by text for a number
given. The form has no mailing list box, and a file's column for one is ignored.

Staff may link one column of yes and blank to one event to come. A yes then
registers the person on Luma, who emails them, unless they're already going. The
preview shows what importing will do for each person, and importing checks
that's still so.

**WhatsApp groups** (`whatsapp-community`) come from a CSV of the members of
our WhatsApp community, or of one of its local groups, which an admin exports
and staff upload on the same page, choosing WhatsApp community at its top.
An upload is a row of `signup_uploads` of the kind `whatsapp`, with the
group's name as its note and, for a local group, its town. Each member is an
entry with their number, their WhatsApp profile name or `''`, and no email,
dated when it was uploaded. A row is held back for a number that's missing,
can't be made international ("Phone numbers", below), is on another row, or is of
someone erased (`whatsapp_erased`, "Erasure", below). A number already
uploaded under the group's name, in any case, gets no other entry, so an
upload only adds people: nobody is marked as having left a group.

Joining the community went through a group, the old waiting room, where a
person talked to an admin and agreed to be messaged. So an entry is a yes to
the newsletter by text, and to nothing else. It's older than any opt-out, whenever it was
uploaded: a stop of newsletter texts in force always wins. The group's name
is the entry's line in a supporter's history, linked to its upload.

### The waiting room

Asking to join our WhatsApp community is a chat with our WhatsApp number.
`/whatsapp`, which every button for the community leads to, shows Turnstile;
past it, the server answers with a `wa.me` link that opens a chat with our
number, a message asking to join typed in it, ending with the code of the
button they came by in brackets: "… I'd like to join (parents)". Our number
is in no page, so a bot reading the site doesn't find it.

The webhook (`lib/broadcasts/whatsapp-webhooks.server.ts`) gives the waiting
room (`lib/broadcasts/waiting-room.server.ts`) every message from someone in
it, unless it quotes a broadcast's message; and, from a number not in it,
one asking to join: "join" anywhere, or a code in brackets at its end, as
they may change the typed message before sending. From a number we've sent
a broadcast, only the button's own message, its code in brackets at its
end, will do, as their "join" may be a reply to the broadcast, which goes
to its replies. Anything else that answers no text of ours is a stray
message, kept in the waiting room too, for staff to answer there.

Someone in it (`waiting_room`, one row per number) is in one of five states:

- **asked**: welcomed by our number, which asked why they're interested,
  and for their postcode and email if they like. They wrote first, so we
  can answer in words of our own for a day, with no template. A reply
  that's only a postcode or email gets one message asking why, unless
  we've said something since the welcome, and they stay asked; their next
  reply goes to the check with it.
- **held**: their reply went to the check, which held it, or couldn't be
  asked, or there was no community link to send. Staff decide on the
  waiting room page, under Supporters, which its notification counts
  ("Notifications"). Each message they write after goes to the check
  again, with all they've said since asking to join: one that passes lets
  them in; otherwise the check's new why replaces the old, and the first
  gets one "someone will check".
- **let-in**: their reply passed the check (Claude Haiku, leniently: any
  sincere reason passes, an empty one, an advert or gibberish is held;
  `lib/broadcasts/waiting-room-check.server.ts`), or staff let them in.
  They become a form entry (`whatsapp-join`), so a supporter, with their
  WhatsApp profile name, number, where they came from as its `utm_source`,
  and the postcode (whole, or its first half) and email the check read in
  their reply. They're sent the community's link, and nothing more. If WhatsApp won't
  take it, as it's over a day since they last wrote, it isn't sent, and the
  staff page says so; asking to join again sends it. A later message with a postcode
  or email updates their entry, which answers it; anything else waits for
  staff, on To check.
- **dismissed**: by staff, for good. Their messages are kept, unanswered,
  and reach neither the check nor staff.
- **stray**: a number not in the waiting room wrote to ours without
  answering a text or asking to join (`keepStray`). It has no `asked_at`,
  as it hasn't asked, and no check: its messages wait for staff, as a let
  in person's do, to reply to or mark Nothing to do. If it later asks to
  join, it's welcomed, as any new number is, in the same chat, and becomes
  asked.

The waiting room page has a tab for each state, newest first; stray's is
Other chats. Held's tab, To check, has those let in or stray who are
waiting for staff too: their
newest message came after our newest, as kept, and after they were let
in and last answered (`dealt_by`, `dealt_at`), as timed. Someone held
whom staff have answered since their newest message is on Gone quiet
instead, as it's their turn, and isn't counted; writing again
puts them back on To check, or lets them in. Only To check is counted,
as it waits for staff. On it, staff can reply to anyone,
while WhatsApp takes our words, within a day of their newest message;
someone held is still let in or dismissed, and someone let in can be
marked as needing nothing more. Someone gone quiet can be followed up
the same way, within a day of their asking. A reply or Nothing to do answers them,
recording who did it; a postcode or email the site keeps answers them
too, with no staff member, unless a message before it waits. Each person is a row
showing their reply, which opens on their chat; rows of those to check start
open. Every message both ways is kept (`waiting_room_messages`) and shown
in the chat in the order they came, as theirs are timed by WhatsApp's
clock and ours by ours. Someone approved who replied has
their reply, in their own words, shown on their supporter page as the
oldest of their notes, read from the chat: not a note anyone wrote, so it
can't be changed, and isn't kept twice.

The community's link is the newest staff set on the waiting room page
(`waiting_room_links`), logged in the audit log. They reset it in WhatsApp
when there's reason to, such as the link seen in public, and paste the new
one.

Joining is a yes to the newsletter by text, as the page and our first
message say; and by email, for an email they give in the chat, which our
first message asks for to tell them of chances to contact their MP. Erasing a supporter removes their place in the waiting room and its
chat; asking again starts afresh.

## Phone numbers

Every phone number is kept in international format, `+447700900123`, or not
at all. `phoneNumber()` (`lib/phone.ts`) is the rule: it drops spaces,
brackets, dots and dashes, gives a UK number from `0`, `44` or `+44 (0)` its
`+44`, and turns `00` into `+`; any other number can't be read. Each way a
number comes in uses it:

- the March form asks the person to fix one it can't read;
- a paper sign-up or WhatsApp upload holds back its row (`bad-phone`), after
  putting back a UK mobile's leading 0, which spreadsheets drop;
- the Luma and CiviCRM imports bring the person in without it, and say how
  many on the run's page, as it's theirs to fix.

The database refuses any other. Its `phone` domain is the same rule as
`isInternational()`, which a test checks on the same numbers
(`tests/phone-numbers.ts`). A column of numbers is checked by a cast to it,
on every row or, where a column holds an email or a number, on the rows
that hold a number (`opt_outs`, `preference_choices`, `supporter_links`,
a WhatsApp reply in `broadcast_replies`). A new one is declared `phone`,
which `tests/checks/phone-columns.test.ts` makes sure of. Code that keeps a
number takes a `PhoneNumber`, which only `phoneNumber()` and
`isInternational()` make, so a number as typed doesn't compile. Queries
match numbers as they're kept, on plain indexes.

A text's copy (`broadcast_messages.address`) isn't checked: its number
comes from a consent, so from a checked column, and the copy is a record of
what went, which a copy skipped as `bad-number` keeps as it was.

## Supporters

One row per person we know of (`supporters`). `supporter_links` ties the
supporter to each record about them in a source: a Luma user
(`luma_user_id`), a form entry (`form_entry_id`) or a CiviCRM contact
(`civicrm_contact_id`).
Records are matched by trimmed, lowercased email and nothing more, so
`jane+luma@` and `jane@` are two people. A WhatsApp member's entry, which has
no email, is matched by its number (`matched_by` `phone`): to a supporter who
gave the number anywhere, or else to a new one, known by the number alone.
The supporter holds no
name, email, phone or place of its own: those come from the linked
records, newest first. A WhatsApp profile name is theirs only when no other
record gives one.

`linkSupporters()` (`lib/supporters/records.server.ts`) only adds links. It runs at
the end of each Luma and CiviCRM import and when a form entry is kept, and
it's set-based, so running it again does nothing. Then supporters who gave
the same UK mobile number (`+447…`) are made
one person, whatever their emails. `merge_supporters_by_phone()` moves the
newer supporter's links, messages and notes to the older, and deletes the
newer. `supporter_merges` keeps the deleted one's ID, so its old page,
`/staff/supporters/people/<id>`, redirects to the supporter it went into. Landlines
and numbers abroad aren't matched, as households and offices share them,
unless either supporter gave the number in a WhatsApp entry: a WhatsApp
account is a phone one person carries, wherever its number is from.

Each source (`lib/supporters/sources.server.ts`) gives three views in one
shape, made in the migrations:

- `supporter_source_<name>` (`source_id`, `email`, `name`, `seen_at`), for
  the matcher;
- `supporter_activity_<name>` (`source_id`, `at`, `kind`, `title`, `detail`,
  `href`, `status`), for the history;
- `supporter_contact_<name>` (`source_id`, `at`, `phone`, `postcode`,
  `latitude`, `longitude`, `city`, `address_first_line`), for contact
  details and places.

`supporter_identity`, `supporter_activity` and `supporter_contact` union
them by supporter. Luma's activity is three arms of `supporter_activity`
itself, as Postgres can't narrow a union inside a join to one supporter.
`supporters_summary` is one row per supporter.

The list reads `supporters_listed`, which is two things together:
`supporters_list`, a materialized view of every supporter's summary and
place, and anyone added since, worked out as the list is read.
`refreshSupportersList()` refreshes the materialized view at the end of each
import that links supporters, and after an erasure. So a supporter's counts,
tags and place in the list are as of the last import, up to an hour old. The
exception is whether they're a Luma contact: what takes them off the
calendar, or its end, is looked up as the list is read (`optedOutOfLuma()`). A
supporter's own page is always as they are now.

When a supporter was first seen is the earliest `seen_at` of their records
(`supporter_first_seen`). `refreshSupporterFacts()`
(`lib/supporters/facts.server.ts`), which `linkSupporters()` runs, keeps it
on the supporter (`supporters.first_seen_at`). So the staff home counts new
supporters by it without working it out each time.

Only staff who can open Supporters' parts see supporters
(`/staff/supporters/people`), and each download of a list of them (supporters,
their blocked addresses) is an audit log entry.

Where they come from:

- **Luma.** The import (`lib/events/luma-import.server.ts`) runs every 5 minutes
  and copies:
  - every public event on our calendar, into `luma_events`;
  - each registered guest, into `luma_guests` (phone, their answers to the
    event's postcode and address questions, `utm_source`; never Luma's
    invited-only rows). "The questions an event asks", below, says which
    questions those are;
  - each of our own events' hosts, into `luma_event_hosts`, and the
    questions it asks those who register, into `luma_events.questions`.
    They come from Luma's details of the event, as its list of events has
    neither. Every past event's details are read once, and those of each
    event still to come every hour until its day is over;
  - every Luma user (guest, host or contact), into `luma_people`, with when
    they joined the calendar as a contact and when a read of the contacts
    last listed them.

  Luma's own IDs are the keys, and only the import writes these tables. The
  public events pages read Luma live.

  A run fetches for about 20 seconds. It reads what's changed first and
  backfills the rest over later runs, and it records how many events are
  still waiting, so the first copy of the calendar takes a few runs. It
  leaves 50 of Luma's 200 requests a minute for the site's own fetches, and
  stops early if Luma answers 429. Working out every supporter's facts and
  the supporters list again takes a few seconds with many supporters. So a
  run that changed nothing does it only if no run has in the last hour.

  The import is the one thing that changes Luma's calendar, and only on
  production. An upcoming event with no tags gets the calendar's tags that
  its name, city and region clearly say (`lib/events/tags.ts`). Where they
  don't, whoever deals with events is asked, once. The import makes no new
  tags.

- **Our forms.** Each form entry is a record ("Form entries", above). Its
  source in `supporter_identity`, `supporter_activity` and
  `supporter_contact` is its form, so staff see which form it was. A letter
  is activity of the entry that sent it.
- **CiviCRM.** Global's UK chapter contacts, pulled hourly ("CiviCRM",
  below), are the members: a member is a contact the latest complete pull
  returns. Each gives its name, city, postcode, number, the day it joined
  PauseAI and what it said it wanted to do. A contact that's gone gives
  none of them, and its history says when it left. Staff see the source as
  "Member". CiviCRM returns the UK members whom we may hold: those who
  joined before July 2026, and those who shared their details with PauseAI
  UK. From 30 June to 4 October 2026 the join form ticked the share box for
  everyone with its required privacy checkbox, so a signup from then counts
  only if they also ticked "Keep me informed" or chose to volunteer or
  lead. Since then the form asks the question on its own.

**Where they are.** The `supporter_place` view gives each supporter's
best-known place, with its coordinates and country. It's the first of these
they have:

1. their newest postcode;
2. the newest city they gave themselves (never Luma's, whose cities are its
   events');
3. the newest event they registered for that isn't a big day or online;
4. the town of the newest local WhatsApp group they were uploaded from, as
   people join a group near them, not always where they live.

Two of a kind can share a time, as the days of a conference someone
registered for at once do. The view then takes the first by what they
gave (the postcode, the city, the event's name), so every read gives the
same place.

Each postcode and town is looked up at postcodes.io once, at the end of each
Luma import (`lib/supporters/places.server.ts`), and a big import catches up
over a few runs. Postcodes are kept in `postcode_places`, each with its
constituency, and towns in `named_places`. A postcode's first half alone
("SE15") says roughly where someone is but not their constituency, so it
gives no MP.

The list's Near filter reads the place. A supporter's MP is the one for
their postcode's constituency. The supporter's page shows the cities they
gave (`givenPlaces()` in `lib/supporters/given-places.ts`).

**Erasure.** When someone asks to be forgotten, staff erase the supporter
from their page (`lib/erasure/erase.server.ts`), under the request's reference.
For each source, what that source holds goes:

- A form entry, with its letter, the letter's events and the copies of
  replies forwarded to the sender. Its row in the send log keeps only that
  a letter went to that MP. For a letter from the letters inbox, the
  supporter's proxy goes too, with every message kept and its blob, and its
  mail in the inbox is moved to Trash.
- A Luma user, with their registrations and contact.
- A member's record.
- Every one-off email with their address on it, and its blob.

What stays is what exists to stop us mailing the address: `email_problems`,
`email_blocks` and `opt_outs`. Some IDs are kept too, so that what was erased
doesn't come back:

- The Luma user's ID goes in `luma_erased`, which the import skips. A new
  Luma account later is a new supporter.
- Their CiviCRM contact IDs go in `civicrm_erased`, in the same way.
- A one-off email's Gmail ID and hashed Message-ID go in `one_off_erased`,
  so that reading its thread again doesn't keep it again.
- Each number they gave, from any source, goes hashed in `whatsapp_erased`
  (`whatsapp_number_hash()`), so a WhatsApp group's next upload holds it
  back rather than add them again.

The audit log entry carries the supporter's ID and the reference, never a
name or address.

An erasure doesn't reach these from here, and has to go to each by hand
(`docs/data-protection.md`):

- Luma's own records;
- the copies of letters and replies in the policy team's Gmail inbox;
- letters sent through the earlier form, in Airtable ("Web form emails");
- Global's own copy of a member, in CiviCRM.

A new source is a table of its own, a column and a widened `CHECK` on
`supporter_links`, its three views and its arms of the union views, a
badge, and its part of erasure.

## Events and their owners

Our events are Luma's, as the import copies them every 5 minutes
(`luma_events`). The staff interface's events page (`/staff/outreach/events`) lists
our own as a table on two tabs: Future, soonest first, and Past, latest
first. The table says how many are going, and is sorted and filtered there
(`lib/events/list.ts`). An event is still to come until midnight in
London on its day, however late it began (`stillToCome()`), so it's on
Future all that day.

Where an event is, the pages say as Luma does: its Venue, the venue and
its city as Luma's event page says them ("The Oxford Blue, Oxford"), or
Online (`lib/events/venue.ts`), and its Tags, as the calendar shows them.
The import keeps Luma's location for an event whole (`location`), with
its full address and more the pages don't show yet, and its `city` and
`region` are worked out from it. An organiser can have Luma show where an
event is only to those registered, often as it's someone's home
(`location_visibility`). Luma's API still gives us the address, which
staff see, with a mark beside the event's name that On Luma finds. The
public site reads Luma's API itself, and leaves the venue out.

From Group by, a chip in the filter bar, what either tab and its filters
find can show in lists rather than the table (`group`, kept by saved filters
and Clear filters). There are two groupings:

- By the owner's address, with the events that have no owner first. That
  list is in red while one of its events still needs an owner.
- By Luma tag, a list for each, so an event with two tags is in both: the
  places first, then Big events, Online and those with no tag.

Staff who see supporters see each event's hosts too, by name, each linked
to their supporter, and can search by the hosts' names and emails. A host's
supporter page lists the events they hosted, beside those they registered
for. Each hosted event is dated when the import first found them a host of
it. For a host found on the event's first read, it's dated when the event
was made on Luma, as Luma doesn't say when someone became a host.

Each event's name leads to its own page (`/staff/outreach/events/<id>`,
`lib/events/event-page.server.ts`), with what the list says of it and a
link to it on Luma. For staff who see supporters, it lists the guests
Luma lists, with how many have each status. Each guest is a row, linked
to their supporter where the site has made one, and never merged with
another guest of the same supporter's: the rule every list of people at
our events keeps ("Conferences", below). Each guest has their status
on Luma, when they registered and when that last changed. Their postcode,
the first line of their address, their phone and the `utm_source` they
came by are shown too, each column only when a guest has one, as only some
events ask. Its button makes a
broadcast by email to the supporters list's Event filter for it (those
going: approved, and still on Luma's guest list), under PauseAI UK Updates
including Luma,
and opens it (`lib/broadcasts/event-audience.server.ts`).

Each event can have one owner on staff
(`event_owners`, `lib/events/staff-events.server.ts`), kept apart from
`luma_events` as only the import writes that. Any staff member can make
anyone with a staff account an event's owner, from the page, but can't
take an owner away. One email goes to the new owner, whoever chose them,
copied to the owner before. It says who gave the event to them and from
whom, and the page says whom it emailed.

At the end of each import, every event still to come with no owner gets one
by the rules in `lib/events/owners.ts`, written there for now: by the place
in its city or Luma tags, or else a default owner. Each owner is emailed
once, listing the events they were given. Someone the rules name who has no
staff account gets nothing. The event then stays with no owner, and the page
shows that as an error until someone takes it (not once it's past, or taken
off Luma). When a staff account is removed, its events lose their owner, and
the next import gives them owners by the rules again.

Each event can have a link to its Google Doc too (`event_docs`). Any staff
member can set, change or clear it on the page, and it can only be a link to
Google Docs or Drive. No one is emailed about it, but the audit log keeps
who changed it.

### The questions an event asks

An event on Luma can ask those who register questions of its own. The
import keeps each event's questions as Luma labels them
(`luma_events.questions`), and an event's page lists them, folded at its
foot, for an event that asks any. On the events list such an event has a
Custom questions lozenge beside its name, and the On Luma filter finds
those that have one.

Of the answers, the site keeps two, finding each question by its label,
in any case (`questionKept()` in
`lib/server/outside-services/luma-guests.server.ts`):

- a postcode, from a question whose label contains "postcode";
- the first line of an address, from one whose label contains "First line
  of your address".

The event's page says so beside each of those questions. A question with
nothing beside it is one whose answers stay on Luma, so one worded another
way, such as "Address line 1", shows as not kept. The same labels say
which questions the site answers when one of our forms registers someone
for an event (`addLumaGuest()`, in the same file).

**A lobbying day's event asks both.** On a lobbying day supporters meet
their own MPs, and are asked beforehand to write to them. The postcode
finds each guest's MP. An MP's office wants a constituent's address before
it takes their letter seriously, so the link to write to their MP fills in
the first line the guest gave ("Fields and parts", above), and without it
each of them is stopped to type it. So whoever sets up a lobbying day's
event on Luma adds two questions, one with "postcode" in its label and one
with "First line of your address", then checks the event's page here says
both are kept.

### Conferences

A conference is a named group of our Luma events that people sign up for
together, such as the days of a PauseCon (`conferences`, and
`conference_events`, a row for each event that belongs to one;
`lib/conferences/`). Luma has nothing that joins the events, so staff
make the conference on the staff site (`/staff/outreach/conferences`), from New
conference. Its form asks for:

- its name;
- its slug, which is in its pages' addresses. The form suggests one from
  the name, staff can type their own, and it never changes afterwards;
- its events, ticked from our events still to come on Luma;
- the nights it offers beds for, none if it offers no beds. The form
  offers the nights from the one before its first event to the night of
  its last (`nightsToOffer()`).

Any staff member can make one and change its name, events and nights.
Each is logged in the audit log.

Nothing about an event is kept with the conference. The list of
conferences and a conference's page (`/staff/outreach/conferences/<id>`) read
each event, and how many of its guests are going and how many wait for a
host's approval, from what the Luma import has, as the events list does.
The list is set out as the mailings' is, a row each under the month its
first event starts in. Under its name is how many have signed up, a
registration each (below), and at its right a count for each event.
For staff who see
supporters, a conference's
button makes an event message to everyone going to any of its events,
once each, as an event's own button does for one event. Whoever makes a
conference starts watching it ("Watching", below).

**Signing up.** People sign up for a conference on a public form written
for it, as each march has its own, since each conference asks different
questions. PauseCon UK 2027's is at `/pausecon-uk-2027/sign-up`,
which its page, `/pausecon-uk-2027`, leads to
(`app/(march)/(pauseai-uk)/pausecon-uk-2027/`; its checks are
`lib/conferences/pausecon-uk-2027.ts`). The form names its conference
by its slug, and its days by the order the conference's events start in,
so it's open only once staff have made the conference with an event for
each day. Every form hands what it checked to the same code, `signUp()`
(`lib/conferences/signups.server.ts`), which:

1. refuses someone whose email has signed up for the conference already.
   The form's page then says so, and asks them to email us about a change;
2. registers them on Luma for each event they chose, with their postcode
   and the first line of their address for an event that asks them. Luma
   emails its confirmation for each, and holds a place at an event that
   needs approval as waiting;
3. keeps the sign-up, whatever Luma said: a form entry, with what Luma
   said for each event (`form_entry_luma`), and a row of
   `conference_signups`;
4. emails them that their request has come, if they asked for a bed or
   Luma holds a place of theirs for approval (`conference-notice`), from
   hello@pauseai.uk by Postmark, as a broadcast goes, so a reply reaches
   someone.

The form's page then has a row for each event they chose, under its date
as the form sets them out: registered, waiting for approval, or not
registered, with a link to that event's page on Luma, where they can
register themselves. What each of those means is said once under the rows.
Someone who asked for a bed has a second card saying we have the request.

A row of `conference_signups` is one person's sign-up to one conference.
Who they are is its form entry. It adds only what nothing else holds:

- `bed`: empty if they asked for none, else where the request stands
  (`waiting`, `approved`, `declined`), with who decided and when;
- `nights`, the nights they chose once the bed was approved, and
  `nights_link_hash`, the hash of the token in their link to choose them
  (below). `hotel_confirmed_at` is unused;
- `answers`, every answer the site only shows, each with its question as
  the person saw it, the form it was on and when it was sent. So a
  question reworded needs no migration, and an old answer stays beside the
  question that was asked;
- `note`, which staff write.

The days they're coming aren't in the row. A conference's page lists, for
staff who see supporters, a row for each registration
(`lib/conferences/registrations.server.ts`): each sign-up, with the Luma
guests under the address it gave, and each Luma user who registered for
its events without the form. It keeps the rule every list of people at our
events keeps, as an event's page has a row for each of Luma's guests: a
row is one registration, linked to its supporter where the site has made
one, and never merged with another of the same supporter's. So someone
who signed up twice, or registered under two addresses, has two rows, each
with its own address, bed and answers, and nothing has to choose which is
theirs. The counts of sign-ups, of places waiting and of beds waiting
count the same rows, so they agree with the list and the review. Each row
says where it stands for every event: as Luma has its guests
(`luma_guests`), or, until the import has copied a new registration, what
the form asked of Luma and whether Luma took them. The sign-ups are a list as
any staff list is: a page of them at a time, newest first, or sorted by
name or by when they signed up, as the page's URL says (`sort`, `dir`,
`page`).

A supporter's page has a card of their sign-ups: each conference, with
where its bed stands, over the events of it they chose or are registered
for, under any of their addresses, as the page is the supporter's. Their events' card leaves those events out, so each is listed once.

Staff decide places and beds on the conference's review
(`/staff/outreach/conferences/<id>/review`), one registration at a time, from a
queue of every one waiting for either, each with its address at the top. Under their answers, it lists the
big events to come, those tagged Big events on Luma but the conference's own, with where they stand for each, such
as whether someone asking for a bed has registered for the march; `BIG_EVENTS_LEFT_OUT` in
`lib/conferences/waiting.server.ts` names those no one plans around. A place is Luma's: the site tells Luma,
which emails the guest. A bed is the site's own
(`lib/conferences/beds.server.ts`): it keeps the decision and emails the
person, from hello@pauseai.uk. An approval's email has their own link to
the conference's nights form, `/<slug>/nights/<token>`, which the
conference's own code serves (PauseCon's is
`app/(march)/(pauseai-uk)/pausecon-uk-2027/nights/`), as listed in
`lib/conferences/nights-forms.ts`. A conference with none can't approve
accommodation, as the email's link would lead nowhere: Approvals says so
on the accommodation row, and the server refuses it. The sign-up keeps only the
token's hash, so the database alone can't open anyone's form, and the link
works while the bed stays approved, until they've sent the form once. The
form's answers join the sign-up's, marked `"form": "accommodation"`, and
the nights it chose fill `nights`.

The conference's page downloads every sign-up as a spreadsheet, for
booking beds: who they are and how to reach them, each event, the bed and
a column for each night, and every question their forms asked.

## Opt-outs

Each time an address or number stopped a topic by a way, and when it
opted back in, if it has (`opt_outs`, `lib/supporters/opt-outs.server.ts`). Keyed by
address, not supporter, because an unsubscribe can arrive before we know
whose address it is; the supporter pages join it to every address a
supporter has. An address is opted out of a topic by a way while it has an
open row, one at most for each. A row is named for what was stopped, the
topic and the way (the consents, below), not for what told us, so an
address has one opt-out in force for each whoever reported it, and its
source says who did.

An open row can stop holding: the latest answer wins (below), so a yes
since outlasts it, such as following our Luma calendar after unsubscribing
from the newsletter, which puts them on Updates + Luma. When
they say no again after that yes, `recordOptOut` ends the old row as the
new one starts, so the new one is the latest answer. Their history shows
the old one ended then. A no said again while the open row still holds
changes nothing.

Three things tell us:

- Luma's `calendar.person.unsubscribed` webhook (`/api/luma/webhook`,
  `lib/events/luma-webhooks.server.ts`), at once, keyed by Luma's `Webhook-Id`
  so a redelivery changes nothing: a stop to events by email, as the
  calendar's emails are about events. Luma doesn't say whether it was an
  unsubscribe, a block or a spam report. `calendar.person.subscribed`
  closes the row, but Luma sends it for a new follower, not for one coming
  back. Unsubscribing from one of the calendar's emails, marking one as
  spam, or being removed or blocked by us takes someone off the calendar's
  list; following it again puts them back as they were, with the date they
  first joined. Unfollowing changes neither. We checked this with a staff
  member's own Luma account against `/v1/calendars/contacts/list` in
  October 2026.
- The end of each of the Luma import's full passes over the calendar's
  contacts, one after another, ten pages a run (`recordContactsPass`). A
  contact it doesn't list is opted out, as `luma-contacts`, from when it
  noticed, unless they already are; an open opt-out of Luma's begun before
  it listed them again is closed. A stop from anywhere else stays open, and
  the pass takes off the calendar anyone it still lists whom something
  other than Luma's own word takes off it (`stillOnCalendar`, and "What
  takes someone off the Luma calendar", below): those CiviCRM stopped, whom
  nothing else takes off, and those whose taking off failed. Only the pass
  reports a failure, on its run, so a short outage at Luma, which the next
  pass gets past, tells no one. That catches what the webhook doesn't: returns,
  removals, blocks, and anyone who left before the webhook was set up on
  22 Oct 2026. So someone who leaves, comes back and leaves again within a
  pass has one opt-out, not two: the second unsubscribe finds the first
  still open.
- The CiviCRM import, hourly (`recordCivicrmLists`, "CiviCRM", below): a
  contact `unsubscribed` from CiviCRM's `newsletter` or `volunteer_updates`
  list is a stop to the newsletter or volunteering by email, as `civicrm`,
  from when the pull saw it. On the list again later, which only the
  person can do there, closes an opt-out begun before.
- A copy of a broadcast's unsubscribe link (`link`), and a mail app's own
  Unsubscribe button, by the copy's `List-Unsubscribe-Post` header
  (`list-unsubscribe`, `/api/unsubscribe/<token>`): an opt-out of what the
  copy went under ("The contact preferences page", below).
- A spam complaint (`postmark-complaint`), from anyone, about any email:
  an opt-out of every bulk email, beside the block it makes ("Email",
  below), which takes the address off our Luma calendar as it's recorded
  (`handleDeliveryProblem` in `lib/oversight/delivery-problems.server.ts`).
- A reply staff record as one (`reply`), of what its copy went under or of
  every bulk email ("Broadcasts to supporters", above), and anything else
  a person tells staff, recorded under their consents on their page with
  how they said it (`staff`). Both name who recorded it.
- The contact preferences page (`preferences`).
- CiviCRM's suppression check just before a broadcast (`civicrm-check`):
  an address PauseAI mustn't bulk email, or email at all.

An opt-out is of one topic by one way, or, by email, of every bulk email
(`bulk`, as CiviCRM's "No bulk emails") or of all email but what the person
just asked for (`all`, as its "Do not email"). Those two stop every topic
of the address.

An opt-out is only ever a real stop, told us by its own sender. Leaving a
box unticked isn't one, nor is CiviCRM's `not_opted_in`: neither undoes a
yes from another source.

Each opt-out of ours that CiviCRM takes goes to its `updateSubscriptions`
too (`lib/supporters/civicrm-updates.server.ts`), so Global's records and mail honour
it: the newsletter by email as an unsubscribe from `newsletter`,
volunteering by email from `volunteer_updates`, and every bulk email as
`no_bulk_email`. An unsubscribe goes only for an address the last pull has
on that list: CiviCRM would mark one never on it unsubscribed, which
nothing could undo. One CiviCRM told us of doesn't go back, and events, or
any stop by text or call, go nowhere. We never set "Do not email", "Do
not SMS" or "Do not phone": those are a person's word to Global, which we
honour ("Whether we'd contact someone", below), and nothing of ours could
lift them again. Each is queued with the opt-out, in `civicrm_updates`, and sent by
the hourly CiviCRM import before it pulls, oldest first, tried again each
hour until CiviCRM answers it.

The opt-ins the person makes themselves on the contact preferences page go
too, beside the words they ticked: lifting "No bulk emails", as
`allow_bulk_email`, and ticking the newsletter or volunteering by email, as
a resubscribe to its list. CiviCRM refuses a resubscribe while "No bulk
emails" is set, after a newer unsubscribe, or for a contact who never
opted in to the list there, which only Global's own pages can change; the
yes stays ours either way. A yes by text or call, or for events, stays
ours.

When CiviCRM accepts an unsubscribe or a resubscribe, the contact's list is
kept as it made it, from when the person did it, before the pull sees it.
So the stop the pull brings in ("CiviCRM", below) is as old as the
person's own, and a box they've ticked since still wins, even within the
hour, before the run.

A new source is a name in the `CHECK` on `source`, and whatever records it.

### The contact preferences page

`/contact-preferences` (`lib/supporters/email-settings.server.ts`) is where anyone sees and
changes what PauseAI UK sends them, and why. Someone asks for a link by
their address, past Turnstile; one goes only to an address we have, after
the page has answered, and the page says the same either way, so neither
its words nor how long it takes says whose addresses we hold. An address
gets one link in 2 minutes and 5 in a day at most. A link works for 7 days. Every copy of a
broadcast has its own link (`/contact-preferences/m/<token>`), which opens the
page with one button that opts out of what the copy went under: following
the link changes nothing, as mail scanners follow links nobody clicked. The
button works forever; the rest of the page for 30 days after the copy went,
then it offers a fresh link. The answer to a stop in WhatsApp has a link
for the number alone, working for 30 days: the page then has that number's
texts and calls, with no email, PauseAI Global's emails or Stop everything,
and once it's run out it says to reply STOP, as there's no address to send
a fresh one to.

The page opens only from a link emailed to the address, or texted to the number, so a box ticked
there is its owner saying yes: a yes from the page (`preference_choices`),
with the words beside it, which wins over an older opt-out. An untick is
an opt-out from the page. Texts and calls are for the numbers of whoever has
the address: a box is ticked where any number says yes, ticking it is a yes
for each number, unticking it an opt-out for each, and leaving it changes
none. Turning off events by email, or every bulk email, takes the
address off our Luma calendar too, on the live site ("What takes someone
off the Luma calendar", below). "No bulk emails" holds
all of its email, which the person can lift there, beside a plain sentence
of what that does; "Do not email" only Global can lift. Stop everything is
an opt-out of every bulk email, and of every text and every call to each of
the numbers (`all` by text and by call), so no yes, now or later, gets
past it till Restart; the page locks their boxes meanwhile.

Someone with "No bulk emails" who ticks a box to hear from us, on the march
form, Email your MP or a paper sign-up form, is emailed how to lift it,
saying where they signed up (`sendBulkNotice`): once a sign-up, and once
in 30 days however many they make. Nobody with "Do not email" is. A notice
that fails is reported, and the sign-up goes on. The paper import's preview marks who will be, and shows the
email.

### CiviCRM

Global's CRM, CiviCRM, is one of our sources (`civicrm_contacts`,
`lib/jobs/civicrm-import.server.ts`): every UK chapter contact its chapter
contacts API returns (`lib/server/outside-services/civicrm.server.ts`, with
`CIVICRM_CHAPTER_KEY`;
[its spec](https://github.com/PauseAI/pauseai-civicrm/blob/main/docs/chapter-contacts-api.md)
is in PauseAI/pauseai-civicrm, which is private), as it told us. The hourly import pulls them all, 500 a page by
contact ID, and keeps each one's contact ID, Airtable ID and address; its
member details (`first_name`, `last_name`, `city`, `postal_code`,
`joined_date`, a day, `intent`, and `phone`), each null when CiviCRM has none; its flags (`on_hold`,
`no_bulk_email`, `do_not_email`, `do_not_phone`, `do_not_sms`); and its
status on the two UK lists, `newsletter` and `volunteer_updates`. CiviCRM
gives no dates but the day they joined, so each flag's and list's `_since`
is when a pull saw it change, and one the same as `first_seen_at` is as it
was when we first saw the contact. A
contact links to a supporter by its address, a new one if nobody has it,
as every source does.

A contact a complete pull doesn't return has left the UK chapter, often by
saying no to sharing with us, though Global doesn't say why: it may have
moved abroad, been deleted or been merged into another contact. It's marked
`gone_at`, its details and lists stop counting, and its history says it left, unless another contact
of the supporter's is still returned, as after a merge. If a pull returns more than
5% fewer contacts than were there, nobody is marked gone, as that's more
likely CiviCRM's mistake, and the run says so, to tell Global. A new hold
blocks the address (`email_blocks`, "Email", below), as a problem of the
kind `hold`, which staff can lift with a note on the blocked addresses page;
only a new hold blocks it again. CiviCRM lifting the hold lifts the block
too, unless another contact with the address is still on hold, and what
waited for the address goes, as when staff unblock it. The chapter contacts
API has no way to lift a hold, so staff lifting a block leaves the hold
there.

Two more of its actions are used: `updateSubscriptions`, for our opt-outs
and the opt-ins made on our page ("Opt-outs", above), and `checkSuppression`, which says whether PauseAI may
email each of some addresses at all, whoever has them, just before a
broadcast's copies go ("Broadcasts to supporters", above).

### Whether we'd contact someone

One place decides whether we may contact an email address or a phone
number about each topic by each way, and why: the `consent_answers` view,
a query for each rule, giving every answer anyone gave, and
`consent_stops`, everything that stops every topic by a way
(`netlify/database/migrations/0145_consents_as_views.sql`, where each
reason is explained). `contact_permissions` picks one answer for each
address or number, way and topic, for everyone at once, so a filter
works it out in one pass; `email_permissions` and `phone_permissions`
are its two channels, and `contact_permission()` looks one up, with any
stop for an address it has no answer for. Everything that asks reads
those: the supporter's page and the list's Consent, Email and Phone
columns, through `permissionsFor()` in `lib/supporters/permissions-for.server.ts`;
the list's Consent filter; and who a broadcast goes to. Their stops are
read through the `contact_unsubscribes` view, by the list's Unsubscribed
filter and the staff home's count of new opt-outs. Nothing else reads `opt_outs` to answer it, and
`tests/checks/opt-outs.test.ts` fails if code outside
`lib/supporters/opt-outs.server.ts` and erasure does.

An address or a number does two jobs, kept apart. It says which records
are one person, so every one is kept and shown, whatever its answers. And
it's a way to reach someone, which needs a yes: the answer is for one
consent and one address, so someone who gave Luma one number and the join
form another has an answer for each.

A consent is a topic, what we'd send, by a way (`CONSENTS` in
`lib/supporters/contact-permissions.ts`): email to an address, or a text (WhatsApp too)
or a call to a number. The topics:

- **Newsletter**, PauseAI UK Updates: a yes on one of our forms, by each
  way its form's row says a yes covers ("Form entries", above). That's a
  box ticked, for email, and for texts on the march's, which says "by
  email and text"; a paper sign-up, where writing an address or a
  number down is joining; a letter on pauseai.info's earlier form before it
  had a consent box (23 September 2026), for email; a WhatsApp member's
  number, for texts, unless a stop of newsletter texts is in force, however
  old. And every
  UK chapter member in CiviCRM, for email, as giving their details to the
  UK chapter is the yes, unless they unsubscribed from its `newsletter`
  list; and every volunteer, by email and text (below).
- **Events**, our Luma calendar: being on it, which registering for an
  event does too, for email. A number given at a Luma registration has the
  answer of the account that gave it, for texts; a number given on a
  march's sign-up, which asks for it "for text updates about events", is a
  yes for texts (its form's `number_gives_event_texts`), as the email
  registered is for email. November 2026's
  sign-up asked for a number for the day alone, so its numbers have no yes
  from that. A no to the newsletter is a no to events too.
- **Volunteering**: CiviCRM's `volunteer_updates` list, for email; and a
  member's number, for calls and texts, if they chose to volunteer or lead when
  joining, or joined before 30 June 2026 on the Tally form, which didn't
  ask: a contact's number and intent from CiviCRM. Such a number is a yes
  to newsletter texts too, and volunteering chosen on the contact
  preferences page is a yes to the newsletter by the same way, unless
  they've opted out of it.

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
on it. A supporter's page has it as a row like a list's: each address that
has joined the calendar, whether it's on it now, and since when or what
took it off (`lumaCalendarAnswers`). An email's unsubscribe link stops the list
it went to: PauseAI UK Updates for either Updates list, never the calendar.

**What takes someone off the Luma calendar.** An address is off the
calendar while it has an open opt-out of events by email, or anything
stops every bulk email to it: "No bulk emails" or "Do not email", whoever
set it (`CALENDAR_STOPS` in `lib/supporters/opt-outs.server.ts`, from
`consent_stops`). That's the person, on the contact preferences page or by
marking an email of ours as spam; staff, from a reply or anything else
they were told; and CiviCRM, by a contact's flags or its check before a
broadcast. A block alone doesn't. The site takes the address off Luma's
list of contacts as a person or staff records the stop
(`offCalendarAfter`), and the Luma import's next full pass over the
contacts takes off anyone it still lists, as many as its run has time
for, so a flag ticked in CiviCRM reaches Luma within a few hours, after
the hourly CiviCRM import has brought it. Once we've taken someone off, Luma stops listing them, which
the pass after records as a stop of Luma's own (`luma-contacts`). A
supporter's page says what stopped it, not that: the latest stop that
isn't Luma's own word. Only following the calendar again puts someone
back, so they stay off after the stop is lifted.

Where a person's own lists are shown (a supporter's page, the supporters
list's Consent column and its download), inc. Luma appears only where
Luma alone reaches them, under its own name for that: elsewhere it says no
more than Updates does. A supporter's page also shows what stopped Luma
alone reaching them, such as an opt-out or a block.

Staff record an opt-out someone told them of with "Unsubscribe them", on
the supporter's page: of a list by a way we can send them, of every bulk
email, or of Luma's own messages while they're on the calendar. PauseAI UK
Updates is offered wherever either Updates list reaches them, so someone
only Luma reaches can be taken off our emails and left on the calendar.

Each answer is yes or no, with a reason from a short list, when, and which
source said so. First, whatever stops every topic by the way: a blocked
address (`email_blocks`, below), then CiviCRM's "Do not email" and "No bulk
emails" for email, "Do not SMS" for texts and "Do not phone" for calls, on
any contact with the address or number, or of a member who gave the number;
and our own stop of every text or every call to the number (`all`), from
Stop everything, WhatsApp's setting or a text it refused. Then the
latest thing the person said about the consent, a stop or a yes, a stop
winning a tie, so a box ticked after an unsubscribe opens it again. Last,
if they said nothing that counts, why not: a box left unticked, not on
the calendar, a member who didn't choose to volunteer, gone from the
chapter. A consent the address or number has had
nothing to do with has no row, unless it's stopped.
A box ticked on the contact preferences page is a yes (`chose`), and an opt-out
of every bulk email or all email is the stop "No bulk emails" or "Do not
email" is; CiviCRM's "No bulk emails" stops nothing once the person lifted
it there since we saw it, unless CiviCRM refused the lift.

The supporter's page shows each yes or stop with where it came from and
when. The list shows an Email or Phone column only
with the Consent filter by that channel, and in it the addresses or
numbers whose answer the filter finds; a download, vCards too, has the
same. The supporter's page shows every address and number, marking a
number no consent lets us use. A broadcast's copies are checked by it just
before they go.

## Email

Everything the site sends, to anyone (`lib/email/email.server.ts`). Every email
goes through `send()` with its purpose, one of those listed in
`lib/email/purposes.ts`, such as `letter` or `broadcast`. Each try is
logged (`email_sends`): when, why, to whom, whether it went, its subject,
its From address, and which backend sent it. The backend is Postmark or a
connected Gmail, either a staff member's or the letters inbox ("Mailings to
politicians" and "Letters through the letters inbox", above). An `imported`
row is a letter Joseph sent, read from his Sent mail.

Every email has its words as HTML as well as text, so a mail app shows it in
its own font, wrapped to its window, where it would show a text-only one in
a fixed-width font or in lines broken at a set width. A letter, its copy and
a mailing, and an answer to a reply, have HTML of their own, from the
editor's document. For any other,
written only as text (a notice, an alert), `send()` makes it
from the text (`lib/email/plain-email-html.ts`): a paragraph for each block of
lines, a bulleted list of lines that start "- ", each web address a link.
The text itself goes unchanged beside it. Postmark is told to leave those links as
written (`TrackLinks`), so a link to a page of someone's own never goes through
Postmark's address. A relay is its sender's message, as it came.

Admins read the log at `/staff/admin/sent-emails` (`lib/oversight/sent-emails.server.ts`), a
page with no visible heading, as the menu names it. A row shows:

- someone outside PauseAI by their name, linked to their page. They're
  found through the row's letter, or by the address if only one person has
  it;
- its outcome, with a bounce or a spam complaint from `email_problems`;
- a link to its letter and its campaign or mailing.

A row never shows the email's text. An admin without `supporters` sees only
the kinds with no supporter's details on them
(`SENT_EMAILS_WITHOUT_SUPPORTERS`), and a line saying the rest aren't shown.

Every address an email is to, Cc'd or Bcc'd to has a name with it: the
person's own name on their own address, `"Jane Smith"
<jane.smith@example.com>`, and their name with "(via PauseAI)" on a proxy
(`nameLine` and `proxyLine` in `lib/letters/proxies.server.ts`). The exception is
staff: we don't know a staff account's name, nor a shared inbox's, so a
alert or an event owner's email goes to the address alone.

When something needs a person, it's a notification ("Notifications",
below), emailed once when it opens to the staff it's for, in one email
(`emailNotification` in `lib/email/notifications.server.ts`), with a link
to where to deal with it.
An error that goes on happening is emailed again at most once a day, and
the waiting room's every 12 hours while anyone waits in it. A Gmail account
the read every 5 minutes couldn't read is one of that job's problems.

Letters to MPs waiting over three hours to go turn the "letters-queue"
health check red, which the outside monitor posts in Discord
(`docs/development.md`, "The health checks").

The backup Worker emails its own problems, to its `ALERT_TO`
(`backup/README.md`).

When an email bounces or its recipient marks it as spam, the problem is
recorded against the address (`email_problems`). A hard bounce or a
complaint blocks the address (`email_blocks`), and `send()` won't send to a
blocked address, for any purpose. Staff see blocked addresses on two pages
over the same tables, split by whether the address is a politician's now:

- politicians' blocked addresses, on Addresses to fix
  (`/staff/politicians/addresses-to-fix`), and on the politician's page;
- every other (supporters', staff's and unknown ones), and every number
  WhatsApp couldn't deliver to, on `/staff/supporters/blocked-addresses`, for
  staff with `supporters`.

Each lists a hundred a page, newest first (`listBlocks` in
`lib/oversight/blocks.server.ts`), filtered by what blocked it and by what
kind of email or text found it out. Each row's History has everything that
happened to it: its bounces, soft ones too, and complaints and holds; a
number's texts WhatsApp refused, and those skipped for it; and each time
staff unblocked it, with why, from the audit log.

Staff can unblock an address that bounced, which asks Postmark to send to it
again, on both its streams (`unsuppress`). The transactional stream refusing
stops the unblock; the broadcast stream refusing doesn't, as a Postmark
server without that stream has nothing suppressed on it, though Postmark
failing does. A complaint can't be unblocked. Unblocking a number forgets
that WhatsApp couldn't deliver to it, so the next text tries it. Either
goes in the audit log as `unblock address`, with the note of why.

What a bounce means depends on the email's purpose, so each purpose can
have a hook, which its feature hands the sending layer
(`lib/email/delivery-problems.server.ts`; letters' are in
`lib/letters/bounces.server.ts`). A letter's hook marks the
letter bounced and emails staff. A purpose without a hook needs nothing
beyond the block.

A new kind of email is a new purpose: add it to `PURPOSES`
(`lib/email/purposes.ts`), which says whether it goes to an address with
"Do not email", what kind it counts as among blocked addresses and whether
erasing a supporter deletes it; give it a name for staff in
`lib/email/copy.ts`; add it to the `email_sends` CHECK in a migration; and
add a hook if a bounce should change anything. If the email is about one record, as a letter is, `email_sends`
needs a column pointing at that kind of record, as `letter_id` does.

An address with "Do not email", in CiviCRM or as an opt-out of all email,
gets only what the person just asked for or did: a link to
the contact preferences page, a letter's copy and their MP's replies to it, which
to them is mail from their MP that we pass on, and the like (`TRANSACTIONAL`
in `lib/email/email.server.ts`); `send()` refuses any other. A broadcast's copies
go by `send()` too, each logged as `broadcast` with its copy ("Broadcasts
to supporters", above).

## Imports

A job that copies data in from outside:

- each body's members: Parliament's, the Scottish Parliament's, the
  Senedd's and the Northern Ireland Assembly's;
- the ControlAI letter, and ControlAI's statement;
- the Luma import;
- the CiviCRM import;
- the Gmail reading;
- the press survey, which finds news that may be coverage of us, for staff
  to add to `/press` from the Press page (`lib/press/`). Each news site it
  meets gets a tier, once: 1, UK national news; 2, major news elsewhere and
  the wires; 3, other real journalism; 4, what isn't independent journalism
  (`press_sources`). A tier 4 site's finds go straight to Removed; a find
  known only by its headline does too if the LLM says it isn't ours, the
  headline doesn't name us, and its site is tier 3 or unknown. On the
  Press page, a detail of a piece that can't be checked, such as its date
  or who it quotes, is left blank or said in its note as unchecked, never
  guessed.

Two more jobs don't import but run on a schedule all the same: the
15-minute sending and the nightly tidying (`JOBS` in `lib/import-runs.ts`). Whatever a
scheduled job does, it goes here, despite the name
(`docs/code-structure.md`, "Scheduled jobs").

Each job runs on a schedule or when staff press its button, and every run is
recorded (`import_runs`):

- when it ran;
- who started it (`nightly` or a staff email);
- how it ended, and why it failed, if it did: the error's words, and for
  an outside service failing, which service and what kind of failure
  (`failure`);
- its problems: what went wrong along the way without stopping it
  (`lib/server/problems.server.ts`). Each is one its feature declared
  (`lib/problems.ts`), kept as its code, such as `letters.copyNotSentYet`,
  its values, such as the letter's ID, its sentence, and the error's own
  words;
- the job's own account of what it found.

A run with problems is amber, "Problems", and lists them under its line.
Staff are emailed about a failure, or about a problem the run before didn't
have, by its code. So a job that keeps going wrong the same way says so
once, whichever letter or event it's about each time, until a run goes right
(`lib/server/import-runs.server.ts`). A problem with an alert of its
own, such as a Gmail account Google disconnected, is marked told, so the
run's email leaves it out. A run can be held for staff to decide on, as a
body's import that would change too much is.

`/staff/admin/scheduled-jobs` shows each job's newest run on a card. Each job's own
page (`/staff/admin/scheduled-jobs/<slug>`, `importPath()` in `lib/import-runs.ts`)
has its button and every run it keeps (`lib/jobs/log-retention.server.ts`, run
nightly):

- for a 5-minute, 15-minute or hourly job, a week of runs, and a month of those that
  failed or had problems;
- for a nightly job, a month of runs;
- for every job, its newest run and a held run.

One run of a job goes at a time, whoever starts it, its schedule or a staff
member's press (`runJob()` in `lib/jobs/jobs.server.ts`). A run marks the job
running (`job_presses`) until it ends, or for 5 minutes if it dies, and the
job's page says so. A run started meanwhile doesn't go, and keeps no run, as
it did nothing.

A press doesn't wait for the run: the job is marked running as the staff
member's, and the run goes on in the background, as a scheduled one does
(`lib/jobs/start-job.server.ts`). The page comes back at once saying it's
running, asks again every few seconds while it is, and shows the run in
the log once it has ended.

Each run is a request to the site, which Netlify stops at 30 seconds. So a
job with more to do than that, as the Luma import has, works for its budget
(`JOBS`) and leaves the rest for the next run.

A job's page shows its runs under a heading for each day (`lib/jobs/run-log.ts`).
A job that runs every 5 or 15 minutes or hourly makes many runs a day,
nearly all alike. So its page shows them in three ways:

- runs that found nothing are gathered together;
- routine runs (of the Luma import and the Gmail reading) are counts;
- anything else, a failure above all, shows whole.

How a page lays that out is in the style guide ("A job's log").

A new job needs:

- its name, page slug and schedule in `JOBS` (`lib/import-runs.ts`);
- its name in the `import_runs` CHECK;
- a result type, and how a run shows (`Run.tsx`);
- a function that does it inside `asRun()`, which keeps the run, named in
  `lib/jobs/jobs.server.ts`;
- its title (`jobTitles`), icon and description (`ImportJob.tsx`);
- if it runs on a schedule, a scheduled function in
  `netlify/functions/<job>/` (`netlify/scheduled.ts`), whose schedule a test
  checks against `JOBS`.

A job that has more to do than a run allows, as the Luma import has, keeps
its place and says in its result what's left.

## Errors

What goes wrong outside a job's run is kept, so that it reaches someone
(`errors_seen`, `lib/oversight/errors-seen.server.ts`). The problems a job
reports as it runs are its run's ("Imports", above), not these. Three things
are kept:

- **An error the server throws** in a page, a route handler, a Server
  Action or the proxy. Next hands each to `onRequestError`
  (`instrumentation.ts`,
  https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation).
  A job that fails is one of these too. A job reports the errors it expects
  as problems and carries on, so one that stops it is a bug: it's kept on
  the failed run, with its words, and here, with its stack trace, and staff
  are emailed about each. A scheduled run throws it on from its route; a
  run a staff member started keeps it with `keepCaught()`, so that the
  job's page still refreshes to show the failed run.
- **A problem reported outside a run**: code that catches an error and
  carries on calls `problem()` (`lib/server/problems.server.ts`), which in a form
  or a webhook has no run to keep it on. It's kept by its code, with its
  sentence and the error's words. One whose own alert has gone (`told`)
  isn't.
- **An error in a visitor's browser**, which the server never sees. An
  error page (`app/global-error.tsx`, with `components/layout/useErrorTold.ts`)
  posts what lost the visitor the page, and a listener
  (`components/layout/ErrorReporter.tsx`, in the root layout) anything else
  thrown from our own scripts, to `/api/browser-error`
  (`lib/browser-errors.ts`).

**One row an error.** Two happenings are the same error when their key
matches: what was running (its kind), where (the route's pattern, never
the request's path, which can hold an ID or a token; for a browser's, the
page's path with each part that's an ID or a number stood for), the
error's class, and its words with what varies taken out, so "No politician
4127" and "No politician 4128" are one (`lib/oversight/error-key.ts`). A Postgres
error is known by its code and constraint, and nothing of its message,
which can quote the value it refused. A problem is known by its code
alone, whatever its sentence says this time. The key is coarse on purpose: two
bugs sharing a row are found a day apart, but one bug making a row each
time would fill the list and the inbox. A row counts its happenings, and
keeps the newest as it was thrown, with its stack trace and, for a
browser's, the browser's name and version.

**Who's told.** Each error to do is a notification, counted beside Errors
("Notifications"). It's emailed when it's new, and at most once a day
while it goes on, saying how many more times. The row is taken before the
email is sent, so two requests failing at once send one. At most
`SERVER_EMAILS_AN_HOUR` go in an hour; past that, a new error opens its
notification without an email, until the hour is up. An email holds the error's words
with what varies taken out, never as thrown, as what's sent to Gmail can't
be erased from here. What a browser throws that doesn't lose the page is
kept and never emailed about, as much of it isn't ours (extensions, in-app
browsers), unless its words have earned an email
(`BROWSER_WORDS_EMAILED`). Nothing is kept in development, where the error
is on the screen. Next answers a missing page, a redirect, and a Server Action posted
by a browser on an older deploy itself, without calling the hook, so none
of those is kept.

**What a browser posts is whatever anyone sends.** So the route takes
only a page of the site's own (the browser's `Sec-Fetch-Site`), caps the
body and cuts each field short; only `NEW_BROWSER_ERRORS_AN_HOUR` new
errors from browsers are kept in an hour, though one already kept is still
counted; their emails have an hour's limit of their own
(`BROWSER_EMAILS_AN_HOUR`), so junk can't use up the server's and hide a
real error; and an email about one says which page, and quotes none of it.
A page tells of each error once, and of `REPORTS_A_PAGE` at most.

**What people see.** Admins see every error at `/staff/admin/errors`, the one
seen most recently first, and each on its own page, with the latest as it
was thrown. An admin marks one done from its page, which moves it from the
To do tab to Done, saying who and when; happening again moves it back.
Emails about it go on as before: marking it done changes neither when the
next is due nor what it says. Visitors and staff alike see Next's own error page in place of
a page that threw, the one it shows when a site has none
(`app/global-error.tsx`): it says only that the page couldn't load, and,
for an error on the server, Next's digest of it, as Next keeps a server
error's words from the browser. The nightly tidying
deletes an error not seen for a month (`lib/jobs/log-retention.server.ts`), so
one that's fixed drops off by itself.

Not covered yet: the site being down, or a scheduled job that stops
running, which keep nothing and need a monitor outside the site; a check
that refuses everyone without throwing, such as a broken spam check on
letters to MPs; and
mapping a browser's minified stack trace back to the source.

## Saved filters

A saved filter is a staff list's filters under a name, for everyone who can
open that list (`saved_filters`, `lib/server/saved-filters.server.ts`, and
`ui/SavedFilters` for how it looks). Politicians, Supporters, Events and the
audit log have them. Anyone who can open a list can update, rename or delete
any of its saved filters. The audit log records each change by the filter's
ID and list, never its name or parameters, which can name a supporter.

Every admin sees the audit log's saved filters, including an admin who may
not see supporters. A filter's name or search can name a supporter, though
entries about supporters stay hidden from that admin whichever filter is on.

A saved filter holds the list's URL parameters (`savedParams()`,
`lib/saved-filters.ts`): the search and every filter, the tab and the sort.
It never holds the page, or who a mailing or broadcast is being chosen for.
The lists that have saved filters (`SAVED_LISTS`) aren't `FILTER_LISTS`
(`lib/stored-filters.ts`), which is the lists a mailing or a broadcast can
be to.

Filters live in the URL, so loading one is a link to its parameters and
`saved=<id>`, which every link in the bar keeps. Nothing is held in the
browser: each page compares its URL with the filter it names, ignoring
order and blanks, to know whether it's been edited. An ID that's unknown,
deleted or another list's loads nothing.

A saved filter can hold a value that no longer exists (its list's
`filter-problems.server.ts`).
The list leaves that value out, the page says so over the list, and it
doesn't count as an edit. Saving an edit to the filter takes the value out
for good.

Erasing a supporter takes their exact names, emails, phone numbers and
postcode, ignoring case, out of every saved filter's name and typed
parameters (`docs/data-protection.md`).

## The audit log

Every change made by staff, or by something acting on its own, records who,
what and the details (`audit_log`, `lib/oversight/audit-log.server.ts`). The actor is a
staff email, or the name of what did it: `sync`, `controlai`, `postmark`,
`send-mailings`, `google`. Admins read the log at `/staff/admin/audit-log`,
searched and filtered by who, what and how recent, and sorted by date, who
or what. A new kind of change logs itself the same way, inside the same
transaction as the change. An entry is kept for a month. One that's part of
a politician's history is kept while the politician is
(`lib/jobs/log-retention.server.ts`).

### What is logged, and when

The rule: **every change to a record about a person or a politician is
logged once, against that record, by whoever or whatever made it**, in the
same transaction. So the record's own page can tell its history
(`politicianHistory` in `lib/politicians/records.server.ts`; a supporter's
history comes from the records themselves). A job that changes many
records logs one summary entry for the run, and one entry per record it
changed.

Reading is logged only where the data is personal and leaves the site: each
download of a list of supporters or their blocked addresses. Nothing else
about reading is logged.

| Action                                                                                                                                       | Actor                                | When                                                                                                                                                                             | Details name                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `add politician`                                                                                                                             | a body's import                      | A body's import adds a politician                                                                                                                                                | `id`, and their details                                                                               |
| `edit politician`                                                                                                                            | a body's import, `sync`, staff       | An import changes a politician's details, or marks them left; staff change a marker, or a salutation or email with a `note` of why; earlier, the copy from Airtable changed them | `id`, `name`, and each field `changed`, before and after; a leaver's `date` and `note`                |
| `remove politician`, `delete politician`                                                                                                     | `sync`, staff                        | Earlier: the politician sync found a record no longer in Airtable; staff deleted one gone                                                                                        | `id`, `name`                                                                                          |
| `set status`                                                                                                                                 | staff, `controlai`                   | A status set or cleared, by hand or by an import of ControlAI's letter or statement                                                                                              | `politicianId`, `ask`, `status`, `date`, `note`                                                       |
| `apply politician import`, `hold politician import`, `apply held politician import`, `discard held politician import`                        | a body's import, staff               | Each import's outcome, and each decision on a held one                                                                                                                           | the `job`, and counts, or the run's `id`                                                              |
| `import ControlAI letter`                                                                                                                    | `controlai`                          | A read of the letter that set or cleared any status                                                                                                                              | counts                                                                                                |
| `add ask`, `edit ask`, `delete ask`                                                                                                          | staff                                | The asks pages                                                                                                                                                                   | `slug`, and the ask's fields                                                                          |
| `add campaign`, `edit campaign`, `delete campaign`                                                                                           | staff                                | A campaign staff made                                                                                                                                                            | `slug`, `title` and `ask`                                                                             |
| `add note`, `edit note`, `delete note`                                                                                                       | staff                                | A note on a politician or a supporter                                                                                                                                            | `noteId`, and whose it is                                                                             |
| `save filter`, `update filter`, `rename filter`, `delete filter`                                                                             | staff                                | A saved filter on a staff list                                                                                                                                                   | `id`, `list`                                                                                          |
| `create mailing`, `schedule mailing`, `reschedule mailing`, `stop mailing`, `delete mailing`                                                 | staff                                | A mailing written on the site                                                                                                                                                    | `id`, and `recipients`, `dueAt` or what it `was`                                                      |
| `start mailing`, `finish mailing`                                                                                                            | `send-mailings`                      | The hourly job starts a scheduled mailing, and sends its last letter                                                                                                             | `id`                                                                                                  |
| `create broadcast`, `change broadcast consent`, `schedule broadcast`, `stop broadcast`, `resume broadcast`                                   | staff                                | A broadcast to supporters                                                                                                                                                        | `id`, and `channel`, `topic`, `recipients` or what it `was`                                           |
| `submit broadcast template`, `withdraw broadcast template`                                                                                   | staff                                | A text's words sent to WhatsApp for approval, or taken back                                                                                                                      | `id`, and the template's `name`                                                                       |
| `set event owner`, `set event doc`                                                                                                           | staff, `sync`                        | An event's owner or Google Doc set on the events page, or an owner given by the rules                                                                                            | `eventId`, `owner` or `url`, `previous`                                                               |
| `add press find`, `edit press find`, `remove press find`, `add press piece`, `edit press piece`, `remove press piece`, `restore press piece` | staff                                | The Press page: a find the press survey made, added to `/press`, edited first or removed; a piece staff found themselves, added; a piece on `/press` edited, removed or put back | `findId` or `coverageId`, and the headline; an edit, what changed; an addition, the article's address |
| `import sign-ups`                                                                                                                            | staff                                | A file of paper sign-ups imported                                                                                                                                                | `uploadId`, `imported`, `heldBack`                                                                    |
| `block address`, `unblock address`                                                                                                           | `postmark`, staff                    | A bounce or complaint blocks an address; staff unblock it                                                                                                                        | `address`, and the `kind` or the `note`                                                               |
| `add staff account`, `set staff permissions`, `remove staff account`, `end staff sessions`                                                   | staff, or the address on first login | The accounts page, a first login, and sessions ended from the accounts page or `/staff/me`                                                                                       | `email`, the permissions `from` and `to`, or `sessions`                                               |
| `connect gmail`, `disconnect gmail`                                                                                                          | staff, `google`                      | A Gmail connected or disconnected on `/staff/me`, or by Google                                                                                                                   | `email`, and `why`                                                                                    |
| `download supporters`, `download blocked emails`                                                                                             | staff                                | A list of supporters, or of blocked addresses with theirs, is downloaded, as CSV, JSON or vCard                                                                                  | the list's `filters` in words, the `format`, how many `rows`                                          |
| `erase supporter`                                                                                                                            | staff                                | A supporter is erased                                                                                                                                                            | `id`, the request's `reference`, and what went                                                        |

Earlier entries keep their own names (`EarlierAuditDetails` in
`lib/audit-events.ts`):

- from before asks and the politician sync: a status set by `campaign`, or
  with `airtable` as its actor, `apply MP sync` and the rest, and
  `import signatories from Airtable`;
- `import web form letters` and `copy PauseAI emails`, from the one-off
  imports of pauseai.info's web form letters and of PauseAI's emails from
  Airtable;
- `view supporter` (`id`), from when each opening of a supporter's page was
  logged;
- `download letters`, from when letters had a download of their own.

Details don't name a supporter. A supporter is given by `id`, and an erasure
by its reference, so the log stays after the person is gone. A blocked
address may be a supporter's, and a download's filters may name one. A
politician's details are public, so theirs are logged in full.

An admin without `supporters` sees the log, and its download, without these
entries (`WITHOUT_SUPPORTERS` in `lib/oversight/audit-log.server.ts`), and with a line
saying so:

- entries about a supporter or a broadcast;
- downloads;
- entries about an address that isn't a politician's.

A new kind of change that names a supporter's details needs adding there.

A new kind of change adds a row to the table above and logs itself the same
way. If it
changes a politician, it names `id` or `politicianId` so `politicianHistory`
finds it. If it blocks or frees an address, it names `address`.

## Staff

Anyone with a pauseai.uk Google account can log in with it
(`lib/accounts/google-login.server.ts`, `lib/accounts/auth.server.ts`). A
session lasts a day. With "Keep me signed in" it lasts 30 days, renewed on
use. Anyone at pauseai.uk can be staff, paid or volunteer. The Google
account decides who can log in: a leaver's is suspended or deleted, so
Google won't sign them in. A session they already have lasts until it ends,
or an admin ends it on `/staff/admin/accounts`.

Google sends people back only to the live site, so a deploy preview's login
goes through it: the live site passes the login on to the preview, signed
with a key only it holds, and the preview logs them in to its own database
(`docs/development.md`, "Gmail and logging in").

The first login gives an address a staff account (`staff_accounts`) with
no permissions, added by `login`. Admins give permissions on
`/staff/admin/accounts`, where they can also add someone before their first
login. To limit someone who's staying, take away their permissions rather
than removing the account: after Remove, logging in again makes a new
account with none.

An account opens the pages about politicians, events and imports
(politicians, an MP's page, asks, mailings, Correspondence, Politicians' blocked
emails, events, imports). Permissions open more
(`lib/accounts/permissions.ts`):

- `supporters` opens every page with a member of the public's details
  (supporters, broadcasts, campaigns and their letters, who wrote to which
  MP, Blocked addresses, Import sign-ups).
- `admin` opens the accounts page, the audit log and the sent emails. It
  doesn't include `supporters`.

A page shows the same to everyone who can open it, with one limit: a
supporter's name and words on their letter to their MP show only on the
Supporters pages. On a politician's page and in Correspondence, and its
download, the letter says "Constituent wrote", with its campaign, date,
status, the politician's replies and a link to the letter's page, and
searching Correspondence by name doesn't find the supporter. A campaign's
letter always goes to the writer's own MP, so "constituent" is always true.

`admin@pauseai.uk` starts with an account that opens every section, as an
ordinary row the migrations add. An admin is whoever can open Staff
accounts. Removing an account ends its sessions. The last admin can't be
removed or lose Staff accounts.

The accounts page shows, for each account:

- when it was added and by whom (or by its login);
- when it last logged in and was last seen (`last_login_at` and
  `last_seen_at`, kept on the account, as sessions are deleted when they
  end);
- its open sessions, which an admin can end.

Anyone logged in on more than one device sees how many under Log out. A
staff member's address in the navigation links to their own page
(`/staff/me`). It has their sessions, where they can end them all, and
their Gmail, which they connect there to send mailings from ("Mailings to
politicians", above).

The staff site is one tree, in `lib/staff-sections.ts`: four sections,
Supporters, Politicians, Outreach and Admin, each with a few parts, such
as Campaigns or Press. The sections are the sidebar's headings and the
parts its links. Every page's address starts `/staff/<section>/<part>/`,
the part's ID, so a part holds its list and every page reached from it: a
campaign's page, and each of its letters at
`/staff/supporters/campaigns/letters/123`. A supporter's page and their
letters are in Supporters' people. The dashboard (`/staff`) and Your
account (`/staff/me`) are outside the tree.

An admin ticks, for each account, the sections and parts it can open
(`staff_accounts.permissions`), on its page's Permissions card, laid out
like the sidebar. A section is kept by its name, and opens every part in
it, a part added later too; a part is kept as `section/part`. A new account
opens Press and Asks. Every page, download and button names its part when
it calls `requireStaff()`, which can't be called without one; someone who
can't open the part gets a page at the same address naming the part they'd
need and the admins who can tick it, each a link to email them
(`forbidden.tsx`, beside the signed-in pages' layout). A button used on
pages in two parts names the part of what it changes: a note on a
supporter needs Supporters' people, one on a politician Politicians'; a
politician's address needs Addresses to fix to unblock, any other Blocked
addresses. The dashboard and Your account name themselves. `canOpen()`,
and `canOpenSql()` for a query, say whether someone can open a part, for
the sidebar, the pages and who a notification is for.
`tests/checks/staff-auth.test.ts` checks every page and download names
its folder's part, and the `permissions` storyboard section checks that a
new account opens only the dashboard, Your account, Press and Asks, and
that none of those holds a supporter's name or email. Every change to an
account is an audit log entry.

A new page in the sidebar is a part in `lib/staff-sections.ts`, with its
name in the shell's copy and its icon, and needs no migration: whoever has
its section ticked can open it at once.

A link in the navigation shows a "new" tag for 3 days after that person
first sees it (a dot on the folded rail). That goes for any part added to
the tree, with nothing else to do. `staff_nav_seen` has a row for each
account and part, with when they first saw it, and the signed-in layout
adds a row for each part an account has none for
(`lib/accounts/nav-seen.server.ts`). A new account has no rows, so its parts
are marked as long since seen, except a part whose entry gives the day it
went live (`added`): that's marked as seen then, so for its first days it's
new to a new account too, and to a fresh development database, whose
accounts start with no rows. A tick gained opens parts that are new to
that person. The layout is kept between pages, so the tag goes at the
next full page load.

### Watching

Staff watch the broadcasts, mailings, campaigns and conferences they work
on, and an email to staff about a broadcast, mailing or campaign is copied
to everyone watching it
(`lib/email/watchers.server.ts`). Making one, sending a text's words for
approval, scheduling or resuming it, answering a reply to it on the site,
and publishing a campaign's letter each start someone watching
(`watchers`, one row per person and thing watched, with what started it),
unless they are already. Only a staff account watches, so a job's actions
start no one, and removing an account ends its watching.

A campaign's or mailing's watchers are told of a politician's address
blocked while letters in it are held for that address, and a campaign's
are copied into the day's report of supporters' copies that bounced.

### Notifications

The words, as the pages say them and as the code names them:

| On the pages               | In the code                                  | What it is                                                                                                                                                                     |
| -------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A notification             | `notifications`, a row                       | Something that needs staff, open till it's no longer true: replies to answer, a job that failed. Shown as a strip at the top of its page, counted in the sidebar, and emailed  |
| A kind                     | `NotificationKindName`                       | What sort of notification: replies on a mailing, a failed job. Each is declared in `lib/email/notification-kinds.ts`                                                           |
| A part of the site         | a part, `NotificationPartId`                 | A part of the staff site's tree (`lib/staff-sections.ts`), such as Broadcasts or Scheduled jobs. Each kind belongs to one. The "i" beside each on Your account lists its kinds |
| Watching, Watch            | `watchers`                                   | Following one mailing, campaign or broadcast, by pressing Watch or by making, sending or answering it. Its notifications are then the watcher's                                |
| Notified about All, on All | deals with, `deals_with`                     | Taking on a whole part of the site: every notification in it is yours. "Deals with" is the code's name for being on All                                                        |
| All, unticked              | no `deals_with` row                          | Only the notifications that are yours anyway: about what you watch                                                                                                             |
| Yours, counted in orange   | a notification is someone's (`WHO`, `yours`) | A notification is yours if you're on All for its part, you watch what it's about, or it's your own Gmail. Others' are counted in grey                                          |
| Email, ticked              | no `not_emailed` row                         | Whether your notifications in a part are emailed to you too                                                                                                                    |

Something that needs staff is a notification (`notifications`), kept open
until it's no longer true. A feature opens one with `notify()`
(`lib/email/notify.server.ts`), which emails it once to the staff it goes
to ("Who's emailed", below; `notification_sends` records each, so a send
that failed is tried again). What it's about is a column with a foreign
key; what no table holds, such as a job's name and counts, is in `facts`,
whose type takes no one's name or address. It can open one quietly, without an
email, or email one already open again (`Sending`); `notifyAfresh()` ends
the one open and opens it anew, for a kind each happening of which is
news. Each kind is declared in
`lib/email/notification-kinds.ts`, with the page it waits on; the feature
that opens it says when it's still true, and gives its words
(`OpenKind`). Every quarter hour, the sending job ends those that aren't
and tries again what failed to send (`sweepNotifications`, called by
`lib/jobs/sending.server.ts` with every kind, by its name, so one left out
is a type error).

A kind's words are one set, in its feature's copy, the same wherever it
shows: a title, one line of detail (what it is, or how it clears), and a
button, by its label and where it goes. The email's subject is the title,
and its body the detail, then any extra lines only the email carries (an
error's text, the messages or finds, a second link), then the button as a
labelled link (`emailOf`). What the words need is looked up by what the
notification is about, its blocked address, mailing, event, Gmail,
template, error or job, or nothing, for a kind open once
(`lib/email/notification-lookups.server.ts`, or the kind's own). A kind can
add lines worked out only as the email is sent (`emailLines`), such as
each message's sender read from Gmail. A lookup or a kind's words
come back as nothing once it's no longer true, so its strip goes before
the sweep ends it.

The sidebar counts what waits beside each page: orange for the staff
member's own, grey for others'. A notification is someone's if it's about
something they watch, their own Gmail, or in a part they're on All for, and only while they can open its part. A kind that counts things, such as replies, counts
each. Each notification is a strip at the top of its page, under its head
(`NotificationStrips`), with the same pill, in its kind's colour: red for
something broken or stopped, amber to decide or look into, blue to check.
News has Dismiss. A kind whose page lists them declares so, and shows no
strip: press finds, errors, the waiting room, and a Gmail disconnected,
which its account's Gmail card shows. A kind can show on the page of what
it's about too: people waiting for a place, on their conference's. A
strip's button never goes to the page it's on. The page's frame draws the
strips, from the kinds the page names, so no page can leave one out or say
the same in words of its own (docs/code-structure.md, "Pages").

The kinds, each declared with its page:

- **A politician's address blocked**, on Addresses to fix
  (`lib/email/address-notifications.server.ts`): open until the address is
  unblocked, which deletes the block, or the politician's address changes.
  It's theirs who watch a mailing or campaign with letters held for the
  address: waiting for it, refused by it, or bounced from it.
- **Replies waiting on a mailing**, on Mailings, **on a campaign**, on
  Campaigns, and **on a broadcast**, on Broadcasts
  (`reply-notifications.server.ts` in each feature): one for each with any,
  counting what its tab of replies to check counts, letters or people, not
  each reply, counted again whenever a reply may have come or been dealt
  with. They're the watchers'.
- **An import held**, a body's import of its members, on Scheduled jobs
  (`lib/politicians/import-notifications.server.ts`): open until applied or
  discarded.
- **A job's run failed**, and **a run's new problems**, on Scheduled jobs
  (`lib/email/job-notifications.server.ts`): the import log tells
  `alertStaffOfRun` of every run, which ends what a run no longer bears out
  and opens one afresh for what's newly wrong.
- **Mail in the letters inbox not understood**, news on Correspondence
  (`lib/jobs/inbox-notifications.server.ts`): open until dismissed.
- **An event to tag**, one of ours the Luma import couldn't tell the tags
  of, on Events (`lib/events/tag-notifications.server.ts`): open until it's
  tagged on Luma, passes, or leaves the calendar.
- **Press finds waiting**, on Press (`lib/press/find-notifications.server.ts`):
  one, counting them, counted again after each survey and each find judged.
- **A Gmail disconnected**, on the account's own page
  (`lib/email/gmail-notifications.server.ts`), and the account's; the
  letters or policy inbox's is its own kind, red, on Scheduled jobs. Open
  until it's connected again.
- **An error seen**, on Errors (`lib/oversight/error-notifications.server.ts`):
  open till an admin marks it done, and again when it happens again, or
  quietly by Mark not done. It's emailed when it's new, then at most once a
  day while it goes on, with how often since; past the hour's limit
  (`SERVER_EMAILS_AN_HOUR`, `BROWSER_EMAILS_AN_HOUR`), it opens without an
  email, as does a browser's error that's never emailed.
- **People in the waiting room to check**, counted beside Waiting room, with
  no strip, as the page lists them (`waitingRoomWaits` in
  `lib/broadcasts/waiting-room-count.server.ts`): one, open while anyone is on
  To check, counted again whenever someone writes or staff act. It's emailed
  when someone first waits, then again every 12 hours while anyone still
  does (`REMIND_HOURS`).
- **A broadcast waiting or held back**, and **a broadcast that gave up**,
  news on Broadcasts (`lib/broadcasts/broadcast-notifications.server.ts`):
  the first open till it sends or stops, the second till it's resumed or
  dismissed. They're the broadcast's watchers'.
- **A WhatsApp template sent for approval, approved, rejected, or paused**,
  news on Broadcasts, each about its template, and so the watchers' of the
  broadcasts on it: open till WhatsApp decides, while a draft on it waits
  to be scheduled, till it's sent again, and till WhatsApp allows it
  again. Each decision opens one afresh.
- **What WhatsApp says of our number or account**, news on Broadcasts,
  with what it said as it said it. Each opens afresh.
- **Mail that matched nothing** in a shared mailbox, news on Correspondence
  (`lib/letters/unmatched-notifications.server.ts`), counting the messages
  since the last one ended. The email lists each by sender and subject,
  read from Gmail as it's sent.

**Who deals with what.** Each kind belongs to a part of the staff site
(each kind's `part`; `NOTIFICATION_PARTS` lists the parts with any).
Broadcasts has a broadcast's replies, the WhatsApp templates' news, a
broadcast waiting or given up, and what WhatsApp says of our number;
Campaigns, a campaign's replies; Mailings, a mailing's; Correspondence,
the letters inbox's mail not understood and mail that matched nothing;
Addresses to fix, a politician's address blocked; Events, an event to
tag; Conferences, people waiting for a place; Press, finds to judge;
Scheduled jobs, an import held, a job's failures and problems and an inbox
disconnected; and Errors, an error on the site. Your account's
Notifications card is laid out like the sidebar, a heading for each
section and a row for each of its parts with notifications, with a tick
for All and a tick for Email. On All, every notification in the part is
theirs; without it, only what's about mailings, campaigns, broadcasts and
conferences they watch. An admin can change both on the person's page
under Staff accounts, logged as a permission is (`deals_with`,
`lib/accounts/deals-with.server.ts`). Someone is offered only the parts
they can open (`notificationPartsFor` in `lib/accounts/deals-with.ts`).
Someone is always on All for each part: the migrations put the admins on
All for every part nobody else was, and a change that would leave one
with nobody is refused, whether to what someone's on All for, their
permissions or their account's removal (`leavesNobody`). A Gmail
disconnected belongs to Your account's page, and is only ever its
owner's.

A notification is theirs only while they can open its part
(`canOpenSql()` in `EACH`, `lib/email/notify.server.ts`), whether they're on
All for it or watch what it's about. So a politician's address blocked is
theirs who are on All for Addresses to fix, and theirs who watch a
campaign or mailing with letters held for the address.

**Who's emailed.** Each person ticks, for each part, whether it's emailed
to them, and an admin can on their page; unticked is a row in
`not_emailed`. A notification is emailed, in one email to them all, to
each of the staff it's for, but those who asked not to be emailed about
its part (`EMAIL_TO` in `lib/email/notify.server.ts`). A Gmail's is its
owner's, and always emailed. The kinds are held to the code's list by a
constraint in the database, which a test checks; the parts are the code's
alone.

## The public site's content

The rest of the site is content more than data: people's stories, local
groups and their pages, press coverage, blog posts, the board
(`lib/content/`). Events are the exception: Luma's calendar is the source
of truth, and the public pages read it live; the copy the import keeps is
for the staff interface, not for them.

**A group** has a page of its own, in the Groups menu. A local group is a
place's (`lib/content/local-groups.ts`), with a pin on the home page's map.
An affinity group is of people with something else in common, such as
parents or teachers (`lib/content/groups.ts`), and has no place. Every
group's page is the same component with the group's content
(`lib/content/group-pages.ts`), and lists the group's events from the
calendar: a local group's by its place names in an event's name or address,
an affinity group's by its name in the event's (`eventMatchers`). Every
page ends with the same contact section: a sentence, then a button for the
WhatsApp community and one to email, the group's own address first where it
has one. To add a
group, add it to its list and its content, and a `page.tsx` for its path;
for a local group, add its link to the menu too (`components/layout/Nav.tsx`).

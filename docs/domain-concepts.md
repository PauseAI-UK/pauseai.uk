# Domain concepts

This doc describes the things the site's features are built from, and how
far each is generalised. A new feature should use these, or grow one,
rather than make its own: a new kind of email is a new purpose of the one
email concept, not a second email system. The features themselves are
listed in the README. Where their code goes and how it's written is in
`docs/code-structure.md`, whose "Feature folders" says which staff feature
holds each.

Each section says what the concept means, why it's the way it is, and how
to add another of its kind. What each module does, step by step, is in the
comments on its code, which each section names.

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
  circumstances, so they show only on the Supporters pages ("Staff",
  below), and erasure deletes them.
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
Ireland Assembly, and others (`HOUSES` in `lib/politician-houses.ts`).

A notable person has what all kinds share, such as a name, a salutation,
an email, notes and a status. A politician (`politicians`) adds a house, a
constituency if they have one, a party and a country. The child row joins
its parent by a composite foreign key `(id, kind)`, so it can only be the
kind its parent says. Everything else points at the parent. So a new kind
of notable person, such as journalists, is a new value of `kind` and a
child table, and changes nothing else. A politician who leaves office is
marked, never deleted, so their history stays.

**Salutations.** A salutation, the words after "Dear", is made by a rule
from what the politician's body lists (`lib/politicians/salutation.ts`),
and staff can correct it, saying why. An import keeps a salutation staff
set by hand, and reports where the body's own title for them differs, for
staff to check. A member whose list records no title for them, as an
MSP's and an MS's never does and an MLA's may not, has Mr or Ms by their
gender, from Wikidata where their list has none. A title the Assembly
records that the rule doesn't know, such as "Rev", is kept as listed.
Gender is read only to choose Mr or Ms, never kept.

Where they come from:

- **Each body's own list**, imported nightly
  (`lib/politicians/imports.server.ts`, and
  `lib/politicians/import-changes.ts` for what an import would change):
  Parliament's, both Houses, and the Scottish Parliament's, the Senedd's
  and the Northern Ireland Assembly's. Each politician keeps the ID their
  body gives them (`politicians.official_id`), and is matched by it. What
  each body is, from its list to its import's own steps, is its definition
  (`lib/politicians/bodies.ts`, `lib/politicians/body-imports.server.ts`).
  An
  import is held for staff to apply or discard if it would change many
  politicians at once, rename anyone, or give an MP a constituency that
  isn't spelt as the official list has it, as no postcode would find them.
- **A politician's email** stays as it is unless their body listed it and
  has stopped, when it moves to the one the body lists. So an address
  staff found, such as a Lord's own, stays. The House of Lords' shared
  inbox, which most Lords list as their only address, is never anyone's
  (`SHARED_INBOXES` in `lib/politician-houses.ts`). Staff set an email by
  hand saying why, and the old address stays theirs, for linking emails
  ("One-off emails", below).
- **Airtable's UK Parliamentarians**, which the policy team kept, isn't
  read. A politician who was in it keeps that record's ID (`airtable_id`),
  and the salutation, markers and notes copied from it.
- **Test MPs** are fixed, each found by a test postcode and each standing
  for one case, such as an MP who has signed, or one whose email bounces
  (`lib/politicians/test-mps.ts`). A new case that a person would see gets
  a new test MP.

Only an MP in office in the Commons is found by postcode. Writing to anyone
else would need a way to find them (a region for an MSP, a list for peers).

**Counting their emails.** The politicians list and the top of a
politician's page show the same counts of emails to them and from them,
and the same first and last activity, as one piece of SQL counts them for
every politician at once (`lib/politicians/email-counts.server.ts`, and
`POLITICIAN_ACTIVITY` in `lib/politicians/records.server.ts`). A message is
from them when it's from their office: an address of theirs, one on a
domain of their own, or any parliament's address.

## Asks

An ask is something we ask notable people to do whose answer we record:
sign something, such as a letter, a statement or an early day motion, or
come to an event (`asks`, `lib/asks/asks.ts`). Its kind is `letter`, for
anything signed, or `event`. Staff add, change and delete asks on
`/staff/politicians/asks`, or from a mailing's Ask.

An ask's slug never changes, and its kind is fixed once anyone has
answered. An ask can be deleted only while nothing refers to it. The asks
the code names (`NAMED_ASKS`) can be changed but never deleted, as
campaigns, the public list of signatories and the imports depend on them.

A person's answer to an ask is a status (`ask_statuses`), one row per
person per ask. Someone who hasn't answered has no row, unless staff
marked them invited. Each kind allows its own statuses
(`ask_kind_statuses`, mirrored by `ASK_STATUSES`), and a new status is a
row there. An `other` answer's note says what it was, such as "Tentatively
said yes".

**Invited.** Someone asked who hasn't answered is invited. It's worked out,
not kept, for anyone a letter put the ask to: a supporter's letter puts its
campaign's ask, and one of ours its mailing's, unless the letter never
reached them (`lib/asks/invited.ts`). For someone asked another way, in
person or by a one-off email, staff mark them: a row with the status
`invited`, which either kind allows, with a note of how they were asked.
So where someone stands on an ask is an answer, invited, or never asked
(`standing()` in `lib/asks/asks.ts`).

Invited isn't an answer. Whatever counts or finds answers leaves the row
out (`answerSql()`, `isAnswer()`).

Staff set statuses by hand, with a note, for every ask but those an import
sets (`IMPORTED_ASKS`): ControlAI's letter to the Prime Minister, from the
names in its PDF on controlai.org; ControlAI's UK campaign statement, from
its page's links to each supporter's page on their body's site; and the
early day motion for a global pause on superintelligent AI, from
Parliament's API for motions. An EDM is open to sign until Parliament's
session ends. A status whose `updated_by` is `airtable` was copied from
Airtable's records, and staff change those like any other.

## Campaigns

A campaign is one letter many supporters send, for an ask or for none
(`campaigns`), such as asking their MP to sign the letter to the PM, or to
come to a bill's debate. Each is keyed by its slug, which its page's URL
and its letters use, and its row has its title and names its ask. Its row
says which of three kinds it is (`kind`), and what each kind means, such as
whether it has a page on the site or staff can edit it, is
`CAMPAIGN_KINDS` (`lib/campaign-kinds.ts`):

- `code`: a campaign in the code has its page, the page's words, its
  attachments and its words for moving on there (`campaigns` in
  `lib/content/pauseai-uk/email-your-mp.ts`). Its title and ask are its
  row's alone.
- `staff`: a campaign staff made, with no code, from New campaign on
  `/staff/supporters/campaigns` (`lib/campaigns/made-campaigns.server.ts`),
  whose row says who made it.
- `pauseai-info`: pauseai.info's old campaigns, which have a row, where
  their letter was read, and no code.

Its subject and letter are staff's, written on the staff site and kept in
`campaign_letters` (`lib/campaigns/campaign-letters.server.ts`). A row is a
version, published or the draft staff are working on, at most one draft a
campaign. The database refuses any change to a version once it's
published. The letter is a mailing's (`lib/mailings/doc.ts`), with fields
and parts only for MPs who stand somewhere on an ask ("Who a part is for",
below).

Supporters start from the latest published version, and the campaign isn't
open until there's one. A letter keeps the version it started from
(`campaign_letter_id`) and the draft filled in for its MP (`draft`), and
the server rebuilds that draft from the version the form says it began
with, so how much the supporter changed is measured against what they
were given.

The list in code is in priority order: a person writing to their MP is
shown the first campaign whose ask that MP hasn't met, by the answer that
agrees to it (`ASK_KINDS` in `lib/asks/asks.ts`). So the last campaign
is one nobody has done, and there's always one to move on to.

A new campaign in the code is an entry in that list, its row in a
migration, of the `code` kind, its page in
`app/(sites)/pauseai-uk/(site)/campaigns/<slug>/`, and a link in the nav.
Writing its letter, previewing it and "sent" are the pages every campaign
with a page shares, in `campaigns/[slug]/`. Staff then write and publish
its letter.

A campaign staff made has its title over the form at `/campaigns/<slug>`,
with no words or attachments of its own. It isn't in the nav, and no other
campaign's page moves anyone on to it, as that order is the code's list.
Its slug never changes, so links already sent still work, and once
supporters have written letters for it, its ask is fixed, as its answers
are counted by it.

Staff see a campaign as a mailing, from supporters rather than PauseAI
(`lib/campaigns/campaigns.server.ts`), with each version of its letter and
how much people changed it. One of pauseai.info's old campaigns has a
version for each commit of its form that was live when a letter was written
(`FORM_VERSIONS` in `lib/content/pauseai-uk/pauseai-info-form.ts`).

## Letters

Every letter to a notable person is a row of `letters`, with a child row
for what its kind has, joined as notable people are. Its status is one of
those in `lib/letters/status.ts`, and changes only through `transition()`
(`lib/letters/lifecycle.server.ts`), which logs the change in the letter's
history (`letter_events`), where replies and automatic replies go too. A
letter's ask is its campaign's or its mailing's, never its own.

**A supporter's letter** (`letters_from_supporters`) has its campaign and
subject, and the form entry of the person who sent it (`entry_id`; "Form
entries", below), which holds who they are. Each sender email can send one
letter per campaign, except to a test MP. A letter goes through the
letters inbox, and its row names the supporter's proxy (`proxy_id`;
"Letters through the letters inbox", below).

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
The same goes for every field: a mailing's `constituency` is its
politician's, and a broadcast's `mpConstituency` its reader's MP's. A
politician's fields are written once, with their labels and how each is
filled in, and each letter offers some of them
(`lib/politicians/letter-fields.ts`).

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

A part about a broadcast reader's MP never goes to a reader with no MP,
with Only or with Except (`bodyFor()`). Readers with no MP are reached
with "Except those who have an MP". A field about their MP can go in any
part about their MP, or anywhere in a broadcast whose filter finds only
those with an MP (`onlyWithMp()`). That a broadcast's audience all have one
today isn't enough: who it goes to is found again when it sends.

Email your MP's form is told only the conditions an MP meets that a
published version of a campaign's letter has a part for
(`formConditions()`), so the site says no more of where an MP stands than a
letter does.

How a letter's history is laid out is in `docs/staff-pages.md`, "A
history".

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
keyed by their email address, so it's the same in every letter. A proxy's
address is easy to guess, which is harmless, as only mail that Google
found is from one of a letter's two parties is relayed.

- **Sending** (`lib/letters/sending.server.ts`): a letter that passes the
  form's checks is kept, `queued`, and never deleted for failing to send.
  The letter goes from the supporter's proxy to the MP alone, then the
  supporter's copy from their proxy to them, with Reply-To the MP's proxy,
  so Reply and Reply all reach only our proxies. What can't go at once
  waits, with its reason, for the `send-mailings` job
  (`lib/letters/queue.server.ts`). A letter that can be sent and has waited
  for hours turns the "letters-queue" health check red. A letter, copy or
  relay whose send broke off with no answer doesn't wait: Gmail may have
  taken it, so it's left `sending` and a later run marks it uncertain, for
  a person to check. The run that marks a letter, a copy, a relay or a
  mailing's letter so reports it as an amber problem, naming it, so staff
  are told to look in the Sent mail it would be in: the letters inbox's,
  or for a mailing's letter, its mailing's mailbox's. The page a letter's
  writer sees says we have the letter and someone will check that it
  reaches their MP.

- **Reading and relaying** (`lib/letters/letters-inbox-reading.server.ts`,
  `lib/letters/relays.server.ts`): the `read-gmail` job reads the letters
  inbox, Spam included, as all of its mail is ours, and relays each
  message from one side to the other, the same message, byte for byte.
  Nobody the office copied in gets it. Mail the read can't account for,
  such as one from a stranger or a forgery, is labelled "Not understood"
  and left in the inbox, so the inbox holds only what needs a person. It's
  a problem of the run, which emails staff once ("Notifications", below).

- **Bounces**: when the letter, or a relay to the MP, bounces hard, the
  site blocks the MP's address, emails staff, and tells the supporter, in
  our own words, in their copy's thread. If that notice can't go as the
  bounce comes, a later run of the queue sends it (`tellOfBounces` in
  `lib/letters/queue.server.ts`). Once staff unblock the address,
  or the MP's address changes, what bounced goes again and the supporter
  is told (`resendAfterFix`). That lasts a week (`RESEND_DAYS`). Past it,
  what bounced never goes again, and the supporter is told so, once: a
  letter months old would otherwise go the day someone corrected an
  address.

  When the supporter's copy, or a relay to them, bounces, the site blocks
  their address and holds later relays to them, in case staff unblock it.
  If a relay is still held a day on, the MP's office is told once that it
  can't be passed on (`lib/letters/held-replies.server.ts`).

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
`CopyCounts.tsx` in `app/(staff)/staff/_components/mailings/`). A
broadcast works its copies' states out in SQL (`COPY_STATE` in
`lib/broadcasts/copy-states.server.ts`).
A letter's state is worked out twice, in TypeScript for its tag wherever
it's shown (`letterState`) and in SQL for counting and listing by state
(`letterStateSql`), and a test checks they agree for every status.

A letter is to check while a politician's reply to it waits for staff
(`replyToCheck`). For a mailing's letter, staff answer the reply. A
campaign's letter is the supporter's to answer, as the site relays the
reply to them, so staff record the politician's answer to the campaign's
ask, or say the reply needs nothing (`lib/campaigns/replies.server.ts`).

### Broadcasts to supporters

A broadcast is an email or a text to many supporters at once, and each
supporter's copy of it is a message (`broadcast_messages`). A broadcast is a
row of `mailings` with the audience `supporters`. To staff it's apart from a
mailing: Broadcasts are at `/staff/supporters/broadcasts`, under
Supporters, and mailings to politicians are under Politicians, so the
mailings' pages and actions leave broadcasts out. One job, `send-mailings`,
sends both. How a run of it sends a broadcast, when it waits, rests and
stops, is in the comments of `lib/broadcasts/sending.server.ts`, and the
rules the pages share with it are in `lib/broadcasts/broadcasts.ts`.

- **Channel and list.** A broadcast has one channel, email or text, and
  the list it goes under, which together are its Consent (`broadcastTerms`
  in `lib/broadcasts/broadcasts.ts`; the lists are in "Whether we'd
  contact someone", below). It goes to those who answered yes to any of
  the list's topics by that channel. "Not sure" isn't enough.

- **Who.** A broadcast goes to those the supporters list's filter finds. The
  filter is kept as its URL parameters, and there are no ticks. Scheduling
  doesn't fix who a broadcast goes to. Sending finds them when it starts:
  those the filter finds whom `contact_permissions` says yes for
  (`lib/broadcasts/recipients.server.ts`). Each person gets one copy, at
  the newest of their addresses or numbers that said yes.

- **An event message** is a broadcast under no consent (`mailings.to_going`;
  `toGoing` in `lib/broadcasts/broadcasts.ts`). It goes to everyone going
  to the events its Event filter names, whatever lists they're on and
  whatever they've opted out of, as it's only about those events and so
  isn't marketing. Its foot names the events they're going to, each with
  its page on Luma, where cancelling stops these, as with Luma's own event
  emails, and has no unsubscribe link. It keeps a broadcast's one-click
  header, which a mail app's own Unsubscribe uses: that stops PauseAI UK
  Updates and leaves event messages coming.

- **A rolling broadcast** keeps adding people (`lib/broadcasts/rolling.ts`):
  it goes to each person so many days after something they did. Someone
  with a copy, whatever became of it, never gets another, so a second
  reminder is a second broadcast with more days.

- **Fields and parts.** The fields are First name and Name, which every
  reader can be given, as each has a fallback; and their MP's name and
  constituency, and a link to write to them in each campaign, which have
  none. So, unlike a mailing to politicians, a broadcast can be scheduled
  with a field some recipients lack. The exception is a field about their
  MP outside a part only those with an MP get ("Who a part is for",
  above).

  The link opens the campaign's form with their name, the postcode that
  places them and the first line of their address filled in, each if known
  (`lib/broadcasts/write-links.server.ts`). The first line is the latest
  they gave with that postcode, on a form or to an event on Luma, as one
  given with another postcode is an address they've left.

- **A text's words** are its WhatsApp template's: the broadcast has none of
  its own, and points at its template (`whatsapp_templates`). A template is
  what staff name and pick. It has one variant, for everyone; or, with a
  condition, a variant for those who meet it and a default one for
  everyone else (`whatsapp_template_variants`). A variant is what WhatsApp
  has and approves. Two templates can share a variant, and words an
  approved variant has are that variant, so they never go for approval
  twice. Every text has the same footer (`TEMPLATE_FOOTER`), so any
  template can go under any topics. A text can be scheduled before
  WhatsApp has approved its words, and goes once they're approved. Once
  approved, WhatsApp can pause or disable a template for its quality,
  which stops every text on it
  (`lib/broadcasts/whatsapp-templates.server.ts`).

- **What sends it.** An email is always from `hello@pauseai.uk`
  (`BROADCAST_SENDER`), where its replies are read. It goes by Postmark's
  broadcast stream, apart from the site's transactional mail, unless its
  writer chooses `hello@`'s own Gmail (`mailings.provider`). Postmark's
  stream manages no unsubscribes of its own: each copy's own link and
  headers, and the check before each send, are all there is. Gmail sends
  up to the account's daily limit (`GMAIL_DAILY_LIMIT`), which leaves room
  under Google's for answers to replies, and the rest go over the
  following days.

  A text goes by WhatsApp's Cloud API
  (`lib/server/outside-services/whatsapp.server.ts`), from our number, on
  the live site alone. Texts go to as many people a day as Meta's
  messaging limit for our business allows. Meta doesn't say how much of
  the limit is used, so the site counts those it texted in the last day,
  as nothing else sends from our number.

- **Nothing goes unchecked.** Just before a copy goes, one whose answer is
  now no is skipped with why, and its address or number is checked with
  CiviCRM's `checkSuppression`, which drops anyone PauseAI mustn't bulk
  email or text ("Opt-outs", below). A broadcast waits while no CiviCRM
  pull has completed for a day, or CiviCRM doesn't answer its check, and
  goes by itself when it can. An event message doesn't wait for CiviCRM
  or ask it who has stopped.

- **When it can't all go.** A copy whose send broke off with no answer is
  never sent again, as it may have gone. A broadcast whose copies keep
  failing rests and then stops, so whatever fails every copy fails a few
  people, not everyone (`FAILURES_TO_STOP`). A limit or an outage that
  passes by itself never counts toward that. A broadcast keeps trying to
  reach those it hasn't until its finish, which staff choose
  (`FINISH_CHOICES`). The shortest, half a day, is under the day WhatsApp
  holds a text back, so a text that mustn't arrive late never does. One
  that stops tells its watchers why and how many it didn't reach, and
  Resume sending sets it going again.

- **What the channels report.** Postmark can take a copy and then say
  nothing more of it for hours. Such a copy, or one soft-bounced, is
  delayed ("How a copy went", above), and doesn't stop the broadcast: it's
  sent once every copy has gone to its channel, as stopping can't help
  those Postmark already has. Gmail says nothing of what arrives, so a
  delay notice it sends back is only in the copy's history, never delayed
  or an error, as the copy may have arrived since. A spam complaint is an
  opt-out of every bulk email. A broadcast whose provider can't send now,
  as a Gmail no longer connected, waits, and its page says why.

  Which provider sends a broadcast, and what each does, is in
  `lib/providers.ts` and `lib/broadcasts/providers.server.ts`.

  WhatsApp reports by its webhook, `/api/whatsapp`
  (`lib/broadcasts/whatsapp-webhooks.server.ts`), and each report is
  applied once, however often it's sent. A message to us that says "stop"
  or "unsubscribe" is a stop of the topics its text went under. One
  answering no text of ours becomes a chat in the waiting room ("The
  waiting room", below). WhatsApp's error for a number it couldn't deliver
  to doesn't say whether the number isn't on WhatsApp, the person hasn't
  accepted its latest terms, or their app is too old, so texts skip the
  number only for a while (`lib/broadcasts/unreachable.server.ts`). A
  refusal it reports by the webhook does what the same refusal does when
  its send says it (`applyRefusal`).

- **Replies and answers** (`lib/broadcasts/replies.server.ts`,
  `lib/broadcasts/answers.server.ts`). A person's reply waits for staff,
  who answer it, record it as an opt-out or say there's nothing to do; an
  automatic one never waits. An answer to an email goes by Gmail from the
  mailbox the reply came to, and is transactional, as it answers what the
  person wrote. An answer to a text goes by WhatsApp, as words of our own,
  which WhatsApp takes only within a day of the person's message. So a
  broadcast's replies waiting are emailed to staff when the first waits.
  An answer whose send broke off with no answer may have gone, so it's
  kept as sending, and Send doesn't send it again.

### Mailings to politicians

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

- **From name.** A mailing goes in a name of its own, or with none, the
  name the Gmail sends as. It always goes from the account's own address.
  Gmail can send as an account's other "Send mail as" addresses too, but
  the API can't tell a Google Group's address from an alias, and replies
  to a Group's address don't reach the mailbox the site reads.
- **Scheduling** needs the Gmail the mailing is from to be connected, and
  no more recipients than one account sends in a day. The site sends fewer
  a day from an account than Gmail allows, counting every mailing
  (`GMAIL_DAILY_LIMIT`), so the person's own email still goes.
- **Sending** (`lib/mailings/sending.server.ts`): the `send-mailings` job
  sends each due mailing's letters at Gmail's pace, checking each just
  before it goes. A mailing's time is one of the job's runs (`SENDING` in
  `lib/staff-time.ts`). A letter a run left marked sending, or whose
  send broke off with no answer, is marked `uncertain`, not sent again,
  as it may have gone: a person checks
  (`uncertainLetters` in `lib/letters/sending.server.ts`). A mailing
  doesn't wait for an uncertain letter, so it finishes, and its page shows
  the letter in red.
- **Message-IDs.** Every letter of a mailing goes with a Message-ID of ours,
  so a reply is matched by the IDs it names. Gmail can send a letter with
  a Message-ID of its own instead (`…@mail.gmail.com`). So after sending,
  the site asks Gmail which one the letter went with, and keeps that
  (`email_sends.rfc_message_id`).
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
  `lib/letters/copy-states.ts`). That's worked out each time rather than
  kept, but for Nothing to do. A staff member setting the politician's
  answer to the mailing's ask deals with it; an import setting the answer
  doesn't. Only the policy team's shared mailbox (`POLICY_INBOX`) can be
  answered from by any staff member; a reply that came to a person's own
  mailbox has Reply only for them. An answer whose send broke off with no
  answer isn't sent again, and the reply says under it to check the
  mailbox's Sent mail.

### Old letters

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

A one-off email is a thread with a politician that isn't a letter of a campaign
or mailing: Joseph's own emails, a volunteer copying policy@, an MP writing to us.
`lib/letters/one-off-emails.server.ts` keeps each message whole, in Netlify Blobs with a
row in `one_off_messages`, in its thread (`one_off_threads`). Staff read them, and
can't change them, on Correspondence (`/staff/politicians/correspondence`)
and on the politician's and the supporter's pages.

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
  their email opens on their page. The next regular read of Gmail then
  searches policy@ and joseph@ for it and keeps what it would have kept,
  as it passed over that mail before the address was known. Staff can
  remove an address they added, or one guessed to be their office's, which
  is then kept as `rejected` so it isn't guessed again.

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
- **Mail that matches nothing,** in policy@ and the group's archive, isn't kept
  unless its thread comes to be kept. Only its Gmail ID is (`unmatched_mail`),
  which a notification counts and reads the sender and subject by again
  as its email is sent ("Notifications").
- **Someone else on a thread.** A thread with anyone on it who's neither a
  politician, on a parliament's domain, nor at PauseAI is marked so
  (`threadsWithSomeoneElse()`). A politician's page names such a thread
  by who it's from, and it's never counted as waiting for the politician's
  reply.

## Form entries

A form entry is one person filling in one of our forms once
(`form_entries`). It holds what they gave, as they gave it, with their
phone number in international format ("Phone numbers", below), whether
they said yes to hearing from us (`contact_consent`), where they came from
(`utm_source`) and when. A city picked from the list of the world's
cities is kept by its id there too (`geonames_id`; "Where they are",
below). `form` says which form, one of `FORMS` in
`lib/supporters/forms.ts`: Email your MP, each march's sign-up, a
conference's sign-up ("Conferences", below), each kind of upload ("Paper
sign-ups", "WhatsApp groups" and "Bulk uploads", below), the WhatsApp
waiting room ("The waiting room", below) and pauseai.info's old letter
form. That form's letters from before it had a consent box, 23 September
2026, are a form of their own (`web-form-before-box`).

The March to Freeze AI's form, on Safe AI Alliance US's site, makes a
sign-up of whichever organisation the person's choice belongs to
(`FREEZE_SIGNUPS` in `lib/events/freeze-signups.ts`): San Francisco's
march's is Safe AI Alliance US's, and London's is PauseAI UK's, each the
march's own form's entry. Someone with no march near them asks to be told
of one, which is an entry of `march-interest`, a form each organisation
has a row for: PauseAI UK's for someone in the UK, and Safe AI Alliance
US's for someone in the US. It asks what that organisation's march's
sign-up asks, and a yes on it means the same. Someone in any other
country is Safe AI Alliance US's too, as an entry of
`march-interest-city`: it asks their city, picked from the list of the
world's cities ("Where they are", below), and no phone number or postal
code, and it has no box: it's a sign-up for Safe AI Alliance US's
updates, so the email given is the yes, as the line by its button says.
Neither is a march's sign-up: each form's entry in `FORMS` says
whether it's one (`march`), whatever the form is called. So on the staff
pages their people have a lozenge of their own, "Wants a march nearby",
which Activities filters by, and are a part of their own in the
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
- `email_gives_newsletter`: whether an email given on it is a yes to the
  newsletter by email, whatever its box said, as Safe AI Alliance US's march
  sign-up's is: in the US anyone who gives an email can be emailed until
  they unsubscribe, and its box is for texts;
- `stop_always_wins`: whether an opt-out of Updates beats its yes, by
  email or by text, however old the opt-out. The WhatsApp community's
  uploads and bulk uploads aren't dated when their people said yes, so
  their yes never beats an opt-out. A paper form's does, if it's newer, as
  signing a form is saying yes again.

A form whose questions change, so that a yes means something else, becomes
a new form, as each march's sign-up is its own, and its old entries keep
what they meant.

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

The reading is liberal about separators, encodings, how a heading is spelt
and ways of saying yes, and about nothing else. A column whose heading
isn't on its list is ignored, so a doubt in a file is settled before it's
imported. A row the reading can't be sure of is held back, with nothing
kept.

The entry is dated midday on the date collected, in the organisation's time
zone. That date is also what makes an import safe to repeat: an email with a
paper entry of that date, at any time of it, gets no other.
Every entry has its box ticked, as signing the paper form is joining the mailing
list. The form has no mailing list box, and a file's column for one is ignored.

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
else who agreed to hear from the organisation, such as Safe AI Alliance US's
list from pauseai.info. It's read and imported as a file of paper forms
is, but signs nobody up for an event. Its `forms` row is a yes to email
alone, and its file's phone column is ignored, as a number we hold is one
we can text. Its yes never beats an unsubscribe (`stop_always_wins`).
Nobody with "No bulk emails" is emailed how to lift it, as that email is
for someone who has just signed a form.

Each organisation has its own `forms` row for it, and the page offers an
organisation the kinds of upload whose form it has a row for: PauseAI UK
all three, and Safe AI Alliance US paper forms and the bulk upload.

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
one asking to join. From a number we've sent a broadcast, only the
button's own message, its code in brackets at its end, will do, as their
"join" may be a reply to the broadcast, which goes to its replies.
Anything else that answers no text of ours is a stray message, kept in the
waiting room too, for staff to answer there.

Someone in it (`waiting_room`, one row per number) is in one of five states:

- **asked**: welcomed by our number, which asked why they're interested,
  and for their postcode and email if they like. They wrote first, so we
  can answer in words of our own for a day, with no template. A message
  that's only the button's words is the button pressed again, not a reply
  (`onlyTheButtons`).
- **held**: their reply went to the check, which held it, or couldn't be
  asked, or there was no community link to send. Staff decide on the
  waiting room page, under Supporters.
- **let-in**: their reply passed the check (Claude Haiku, leniently: any
  sincere reason passes, an empty one, an advert or gibberish is held;
  `lib/broadcasts/waiting-room-check.server.ts`), or staff let them in.
  They become a form entry (`whatsapp-join`), so a supporter, and are sent
  the community's link, and nothing more. If WhatsApp won't take it, as
  it's over a day since they last wrote, asking to join again sends it.
- **dismissed**: by staff, for good. Their messages are kept, unanswered,
  and reach neither the check nor staff.
- **stray**: a number not in the waiting room wrote to ours without
  answering a text or asking to join. Its messages wait for staff, with no
  check.

Only those waiting for staff are counted: those held, and those let in or
stray whose newest message came after our newest and after they were last
answered. Staff can reply to anyone only while WhatsApp takes our words,
within a day of their newest message.

Each reply, Nothing to do, letting in and dismissing by staff is logged in
the audit log, which links to the waiting room opened on the person's row.

Every message both ways is kept (`waiting_room_messages`), and ours says
who sent it (`sent_by`): a staff member, or Sent automatically for the
site's own. Someone let in who replied has their reply, in their own
words, shown on their supporter page as the oldest of their notes, read
from the chat. It isn't a note anyone wrote, so it can't be changed, and
isn't kept twice.

The community's link is the newest staff set on the waiting room page
(`waiting_room_links`). They reset it in WhatsApp when there's reason to,
such as the link seen in public, and paste the new one.

Joining is a yes to the newsletter by text, as the page and our first
message say; and by email, for an email they give in the chat, which our
first message asks for to tell them of chances to contact their MP.
Erasing a supporter removes their place in the waiting room and its chat;
asking again starts afresh.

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

The database refuses any other. Its `phone` domain is the same rule as
`isInternational()`, which a test checks on the same numbers
(`tests/phone-numbers.ts`). A new column of numbers is declared `phone`,
which `tests/checks/phone-columns.test.ts` makes sure of. Where a column
holds an email or a number, the rows that hold a number are checked by a
cast to it. Code that keeps a number takes a `PhoneNumber`, which only
`phoneNumber()` and `isInternational()` make, so a number as typed doesn't
compile. Queries match numbers as they're kept, on plain indexes.

A text's copy (`broadcast_messages.address`) isn't checked: its number
comes from a consent, so from a checked column, and the copy is a record of
what went.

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

`linkSupporters()` (`lib/supporters/records.server.ts`) only adds links. It runs at
the end of each Luma and CiviCRM import and when a form entry is kept, and
it's set-based, so running it again does nothing. Then supporters who gave
the same phone number are made one person, whatever their emails and
whatever the number (`merge_supporters_by_phone()`). `supporter_merges`
keeps the ID of the one deleted, so its old page redirects to the
supporter it went into.

**Views.** Each source gives views in one shape, for the matcher, the
history, and contact details and places, and `supporter_identity`,
`supporter_activity` and `supporter_contact` union them by supporter
(`lib/supporters/sources.server.ts`).

The list reads `supporters_listed`, which is two things together:
`supporters_list`, a materialized view of every supporter's summary and
place, and anyone added since, worked out as the list is read.
`refreshSupportersList()` refreshes the materialized view at the end of each
import that links supporters, and after an erasure. So a supporter's counts,
tags and place in the list are as of the last import, up to an hour old. The
exception is whether they're a Luma contact, which is looked up as the list
is read (`optedOutOfLuma()`). A supporter's own page is always as they are
now.

Staff write notes on a supporter, as on a politician (`notes`,
`lib/notes/`), and the audit log says who added, edited or deleted which
note, never what it said. Each download of a list of supporters, or of
their blocked addresses, is an audit log entry.

Where they come from:

- **Luma.** The import (`lib/events/luma-import.server.ts`) copies our
  calendar's events, their guests and hosts, and the calendar's contacts.
  Luma's own IDs are the keys, and only the import writes these tables. The
  public events pages read Luma live.

  A run has a budget of seconds and shares Luma's limit on requests with
  the site. So it reads what's changed first and backfills the rest over
  later runs, and the first copy of the calendar takes a few runs.

  The import also tags events on Luma. An upcoming event with no tags
  gets the calendar's tags that its name, city and region clearly say
  (`lib/events/tags.ts`). Where they don't, whoever deals with events is
  asked, once. The import makes no new tags.

- **Our forms.** Each form entry is a record ("Form entries", above). Its
  source in the union views is its form, so staff see which form it was. A
  letter is activity of the entry that sent it.
- **CiviCRM.** Global's UK chapter contacts, pulled hourly ("CiviCRM",
  below), are the members: a member is a contact the latest complete pull
  returns. Staff see the source as "Member". CiviCRM returns the UK
  members whom we may hold: those who joined before July 2026, and those
  who shared their details with PauseAI UK. The join form asks that as a
  question of its own. From 30 June to 4 October 2026 it ticked the share
  box for everyone with its required privacy checkbox, so someone who
  joined then counts only if they also ticked "Keep me informed" or chose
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

Each postcode and town is looked up at postcodes.io once, at the end of each
Luma import (`lib/supporters/places.server.ts`), and a big import catches up
over a few runs. A postcode is kept with its constituency, and a
supporter's MP is the one for their postcode's constituency. A postcode's
first half alone ("SE15") says roughly where someone is but not their
constituency, so it gives no MP.

An organisation outside the UK has its country's postal codes as a list,
loaded whole into its own `postcode_places` by the monthly job "Import
postal codes" (`lib/jobs/postal-codes-import.server.ts`), from GeoNames'
file for the country. A form that must have a real postal code, as the
March to Freeze AI's must a ZIP code from someone in the US who is signing
up for no march, refuses one that isn't in the list (`inPostalCodeList()`
in `lib/supporters/postal-codes.server.ts`).
While the list is empty, before the job's first run, it takes any code of
the right shape. From someone in the UK, where there's no such list, the
same form has to have a postcode, and takes any with a postcode's shape. A town is found in the list only when it was given with
its region, as "Lexington, Kentucky" or "Austin, TX".

The world's cities are a list too, kept in the repo
(`data/geonames-cities.json`): GeoNames' cities of more than 15,000
people, and every country's capital, each with its id there, its region,
where it is and, where it has one that isn't its name, its name in
English, as "Cologne" is Köln's. `npm run data:cities` makes it from
GeoNames' files (`scripts/geonames-cities.mjs`). Only the server holds
it. The March to Freeze AI's form asks Safe AI Alliance US's `/cities`
for a country's cities that match what someone has typed (`findCities()`
in `lib/supporters/cities.server.ts`), and what takes the form checks the
id it's sent, and that the city is in the country they said
(`cityById()`). A form entry keeps the city picked by that id
(`form_entries.geonames_id`), with its name in `city`. The database can't
read the list, so where each city picked is is kept there too, one row a
city, added the first time someone picks it (`city_places`), as a town
someone gives is kept once looked up. That row places everyone who
picked the city, by its id, as a name alone doesn't tell Paris in France
from Paris in Texas.

The supporters list's Near filter finds what's typed by the
organisation's place source (`findPlace()`). postcodes.io finds a postcode
or a UK town. A list of postal codes finds one of its codes, or else a
city anywhere in the world by its name (`cityNamed()`): the biggest
called that, so "Paris" is France's, or else the biggest whose name starts
with it, so "New York" is New York City. After a comma there can be one
of the organisation's country's states, by its code or its name, so
"Austin, TX" is Texas's, or else a country, by its name or its code, so
"Paris, US" is the one in Texas. The filter's chip says what it found, a
city with its region and its country, as the form that offers it does,
so staff can see which Vancouver it took and type "Vancouver, WA" for
the other.

**Erasure.** When someone asks to be forgotten, staff erase the supporter
from their page (`lib/erasure/erase.server.ts`), under the request's reference.
For each source, what that source holds goes: a form entry, with its
letter and everything kept of it; a Luma user, with their registrations
and contact; a member's record; and every one-off email with their address
on it. A letter's row in the send log keeps only that a letter went to
that MP, and its mail in the letters inbox is moved to Trash.

What stays is what exists to stop us mailing the address: `email_problems`,
`email_blocks` and `opt_outs`. Some IDs are kept too, so that what was erased
doesn't come back: the Luma user's (`luma_erased`), their CiviCRM
contacts' (`civicrm_erased`), a one-off email's Gmail ID and hashed
Message-ID (`one_off_erased`), and each number they gave, hashed
(`whatsapp_erased`), so a WhatsApp group's next upload holds it back, and
each email they gave, hashed (`email_erased`), so a bulk upload holds it
back, though a paper sign-up or a form takes them again. A
new Luma account later is a new supporter. The audit log entry carries the
supporter's ID and the reference, never a name or address.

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

## Events and their owners

Our events are Luma's, as the import copies them (`luma_events`). The
staff events page (`/staff/outreach/events`) lists our own
(`lib/events/list.ts`). An event is still to come until midnight in the
organisation's time zone on its day, however late it began
(`stillToCome()`).

An organiser can have Luma show where an event is only to those
registered, often as it's someone's home (`location_visibility`). Luma's
API still gives us the address, which staff see, with a mark beside the
event's name. The public site reads Luma's API itself, and leaves the
venue out.

A host's supporter page lists the events they hosted. Each is dated when
the import first found them a host of it, or for a host found on the
event's first read, when the event was made on Luma, as Luma doesn't say
when someone became a host.

An event's own page (`/staff/outreach/events/<id>`,
`lib/events/event-page.server.ts`) lists the guests Luma lists. Each guest
is a row, linked to their supporter where the site has made one, and never
merged with another guest of the same supporter's: the rule every list of
people at our events keeps ("Conferences", below). The page's button
starts an event message to those going to it
(`lib/broadcasts/event-audience.server.ts`; "Broadcasts to supporters",
above).

**Owners.** Each event can have one owner on staff (`event_owners`,
`lib/events/staff-events.server.ts`), kept apart from `luma_events` as
only the import writes that. Any staff member can make anyone with a staff
account an event's owner, but can't take an owner away. An event still to
come with no owner gets one at the end of each import, by the
organisation's rules (`owners` in its entry in `lib/organisations.ts`,
read by `lib/events/owners.ts`). Someone the rules name who has no staff
account gets nothing: the event stays with no owner, and its page shows
that as an error until someone takes it.

### The questions an event asks

An event on Luma can ask those who register questions of its own. The
import keeps each event's questions as Luma labels them
(`luma_events.questions`), and an event's page lists them.

Of the answers, the site keeps two, finding each question by its label,
in any case (`questionKept()` in
`lib/server/outside-services/luma-guests.server.ts`):

- a postal code, from a question whose label says the organisation's
  country's word for one: "postcode" in the UK, "ZIP" or "postal code" in
  the US (`question` in `lib/postal-codes.ts`). The answer is kept as the
  country keeps a code, so "94103-1234" is kept as 94103, and one that
  can't be a code isn't kept;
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
make the conference on the staff site (`/staff/outreach/conferences`),
giving its name, its slug, which is in its pages' addresses and never
changes afterwards, its events, and the nights it offers beds for.

Nothing about an event is kept with the conference. Its pages read each
event, and how many of its guests are going and how many wait for a host's
approval, from what the Luma import has, as the events list does.

**Signing up.** People sign up for a conference on a public form written
for it, as each march has its own, since each conference asks different
questions. PauseCon UK 2027's is at `/pausecon-uk-2027/sign-up`
(`app/(sites)/pauseai-uk/(march)/pausecon-uk-2027/`; its checks are
`lib/conferences/pausecon-uk-2027.ts`). What each conference's code has
is its entry in `CONFERENCE_CODE` (`lib/conferences/conference-code.ts`),
by its slug: its form, the day each of its form's days is on and between
which times, by its clock, whether it has a nights form, and when its form
stops offering beds. A conference with no entry has no public page. The
form gives each day the conference's event that starts then, so it's open
only once staff have made the conference with one event for each day, and
an event on no day, such as a social, is left off it. What every conference's form does once its check has passed is
the same, `conferenceTaking()` (`lib/conferences/signups.server.ts`). It
refuses someone whose email has signed up for the conference already,
registers them on Luma for each event they chose, and keeps the sign-up,
whatever Luma said.

A row of `conference_signups` is one person's sign-up to one conference.
Who they are is its form entry. It adds only what nothing else holds:

- `bed`: empty if they asked for none, else where the request stands, with
  who decided and when;
- `nights`, the nights they chose once the bed was approved, and
  `nights_link_hash`, the hash of the token in their link to choose them
  (below). Nothing reads or writes `hotel_confirmed_at`;
- `answers`, every answer the site only shows, each with its question as
  the person saw it, the form it was on and when it was sent. So a
  question reworded needs no migration, and an old answer stays beside the
  question that was asked;
- `note`, which staff write.

The days they're coming aren't in the row. Where a sign-up stands for each
event is as Luma has its guests (`luma_guests`), or, until the import has
copied a new registration, what the form asked of Luma and whether Luma
took them.

**One row is one registration.** Every list of people at our events keeps
this rule, as an event's page has a row for each of Luma's guests
(`lib/conferences/registrations.server.ts`). A row is a sign-up, with the
Luma guests under the address it gave, or a Luma user who registered for
the conference's events without the form. It's linked to its supporter
where the site has made one, and never merged with another of the same
supporter's. So someone who signed up twice, or registered under two
addresses, has two rows, each with its own address, bed and answers, and
nothing has to choose which is theirs. The counts of sign-ups, of places
waiting and of beds waiting count the same rows, so they agree with the
list and the review.

**Places and beds.** Staff decide both on the conference's review
(`/staff/outreach/conferences/<id>/review`), one registration at a time.
A place is Luma's: the site tells Luma, which emails the guest. A bed is
the site's own (`lib/conferences/beds.server.ts`): it keeps the decision
and emails the person. An approval's email has their own link to the
conference's nights form, `/<slug>/nights/<token>`, which the conference's
own code serves, as its entry in `CONFERENCE_CODE`
(`lib/conferences/conference-code.ts`) says. A
conference with none can't approve a bed, as the email's link would lead
nowhere.

## Opt-outs

An opt-out is a row of `opt_outs` (`lib/supporters/opt-outs.server.ts`):
an address or number stopped a topic by a way, when, and when it opted
back in, if it has. It's keyed by address, not supporter, because an
unsubscribe can arrive before we know whose address it is; the supporter
pages join it to every address a supporter has. An address is opted out of
a topic by a way while it has an open row, one at most for each. A row is
named for what was stopped, the topic and the way (the consents, below),
not for what told us. So an address has one opt-out in force for each,
whoever reported it, and its source says who did.

An open row can stop holding. The latest answer wins (below), so a yes
since outlasts it, such as following our Luma calendar after unsubscribing
from the newsletter.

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
  ("Email", below).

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
("Whether we'd contact someone", below), and nothing of ours could lift
them again. CiviCRM can refuse a resubscribe, which only Global's own
pages can change; the yes stays ours either way.

### The contact preferences page

`/contact-preferences` (`lib/supporters/email-settings.server.ts`) is where anyone sees and
changes what PauseAI UK sends them, and why. It opens only from a link
emailed to the address or texted to the number, which other features make
through `lib/supporters/preference-links.server.ts`. There are three kinds
of link:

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
our Luma calendar too ("What takes someone off the Luma calendar", below).
"No bulk emails" holds all of its email, which the person can lift there;
"Do not email" only Global can lift. Stop everything is an opt-out of
every bulk email, and of every text and every call to each of the numbers,
so no yes, then or later, gets past it till Restart.

Someone with "No bulk emails" who ticks a box to hear from us, on the march
form, Email your MP or a paper sign-up form, is emailed how to lift it,
saying where they signed up (`sendBulkNotice`). Nobody with "Do not email"
is.

### CiviCRM

Global's CRM, CiviCRM, is one of our sources (`civicrm_contacts`,
`lib/jobs/civicrm-import.server.ts`): every UK chapter contact its chapter
contacts API returns (`lib/server/outside-services/civicrm.server.ts`, with
`CIVICRM_CHAPTER_KEY`;
[its spec](https://github.com/PauseAI/pauseai-civicrm/blob/main/docs/chapter-contacts-api.md)
is in PauseAI/pauseai-civicrm, which is private). The hourly import pulls
them all, and keeps each contact's member details, its flags (on hold, "No
bulk emails", "Do not email", "Do not phone" and "Do not SMS") and its
status on the two UK lists, `newsletter` and `volunteer_updates`.

CiviCRM gives no dates but the day they joined, so each flag's and list's
`_since` is when a pull saw it change, and one the same as `first_seen_at`
is as it was when we first saw the contact.

A contact a complete pull doesn't return has left the UK chapter, often by
saying no to sharing with us, though Global doesn't say why: it may have
moved abroad, been deleted or been merged into another contact. It's marked
`gone_at`, and its details and lists stop counting. If a pull returns many
fewer contacts than were there, nobody is marked gone, as that's more
likely CiviCRM's mistake, and the run says so, to tell Global.

A new hold blocks the address (`email_blocks`, "Email", below), as a
problem of the kind `hold`, which staff can lift with a note on the
blocked addresses page. CiviCRM lifting the hold lifts the block too. The
chapter contacts API has no way to lift a hold, so staff lifting a block
leaves the hold there.

Two more of its actions are used: `updateSubscriptions`, for our opt-outs
and the opt-ins made on our page ("Opt-outs", above), and
`checkSuppression`, which says whether PauseAI may email each of some
addresses at all, whoever has them, just before a broadcast's copies go
("Broadcasts to supporters", above).

### Whether we'd contact someone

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
`lib/supporters/contact-permissions.ts`): email to an address, or a text (WhatsApp too)
or a call to a number. The topics:

- **Newsletter**, PauseAI UK Updates. A yes is any of these:
  - a yes on one of our forms, by each way its form's row says a yes
    covers ("Form entries", above);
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

The site takes the address off Luma's list of contacts as a person or
staff records the stop (`offCalendarAfter`). The Luma import's next full
pass over the contacts takes off anyone it still lists, so a flag ticked
in CiviCRM reaches Luma within a few hours. Once we've taken someone off,
Luma stops listing them, which the pass after records as a stop of Luma's
own (`luma-contacts`). A supporter's page says what stopped it, not that:
the latest stop that isn't Luma's own word. Only following the calendar
again puts someone back, so they stay off after the stop is lifted.

**How an answer is picked.** Each answer is yes or no, with a reason from
a short list, when, and which source said so. It's the first of these:

1. Whatever stops every topic by the way. That's a blocked address
   (`email_blocks`, below); CiviCRM's "Do not email" and "No bulk emails"
   for email, "Do not SMS" for texts and "Do not phone" for calls, on any
   contact with the address or number, or of a member who gave the number;
   and our own stop of every text or every call to the number (`all`),
   from Stop everything, WhatsApp's setting or a text it refused. An
   opt-out of every bulk email or all email is the stop "No bulk emails"
   or "Do not email" is. CiviCRM's "No bulk emails" stops nothing once the
   person lifted it on the contact preferences page since we saw it,
   unless CiviCRM refused the lift.
2. The latest thing the person said about the consent, a stop or a yes, a
   stop winning a tie. So a box ticked after an unsubscribe opens it
   again, and a box ticked on the contact preferences page is a yes
   (`chose`). The exception is a yes on a form whose stops always win
   ("Form entries", above).
3. If they said nothing that counts, why not: a box left unticked, not on
   the calendar, a member who didn't choose to volunteer, gone from the
   chapter.

A consent the address or number has had nothing to do with has no row,
unless it's stopped.

## Email

Everything the site sends, to anyone, goes through `sendWith()`
(`lib/email/email.server.ts`), most of it by `send()`
(`lib/email/sending.server.ts`), with its purpose, one of those listed in
`lib/email/purposes.ts`, such as `letter` or `broadcast`. Each try is
logged (`email_sends`). The backend is Postmark or a connected Gmail,
either a staff member's or the letters inbox ("Mailings to politicians"
and "Letters through the letters inbox", above). An `imported` row is a
letter Joseph sent, read from his Sent mail.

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
- **later**: nothing went, for a reason that isn't the email's, so it's
  tried again. Either it passes by itself, as a sending limit or an outage
  does, or it lasts till someone fixes the account, as a refused or unset
  token, a disconnected Gmail and a Postmark account not yet approved do.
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

When something needs a person, it's a notification ("Notifications",
below), emailed to the staff it's for. Two alarms go another way. Letters
to MPs waiting too long to go turn the "letters-queue" health check red,
which the outside monitor posts in Discord (`docs/operations.md`, "The
health checks"). And the backup Worker emails its own problems, to its
`ALERT_TO` (`backup/README.md`).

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

## Imports

A job that copies data in from outside: each body's members, ControlAI's
letter and its statement, the EDM's signers, the Luma import, the CiviCRM
import, the Gmail reading, the press survey, and a country's postal codes.
Two more jobs don't import but run on a schedule all the same, the
15-minute sending and the nightly tidying. `JOBS` in `lib/import-runs.ts`
lists them all, each with its schedule. Whatever a scheduled job does, it
goes here, despite the name (`docs/code-rules.md`, "Scheduled jobs").

Each job runs on a schedule or when staff press its button, and every run is
recorded (`import_runs`): who started it, how it ended, the job's own
account of what it found, and its problems, which are what went wrong
along the way without stopping it (`lib/server/problems.server.ts`). Each
problem is one its feature declared (`lib/problems.ts`), kept by its code,
such as `letters.copyNotSentYet`.

A problem is red when the job isn't doing its work, as when Gmail refuses
an inbox, and amber when the job did its work and left something for
staff to tidy, as a contact's badly formatted phone number. A run with a
red problem is red, "Not working"; one whose problems are all amber is
amber, "Problems".

Staff are told of a failure, or of a problem the run before didn't have, by
its code ("Notifications", below). So a job that keeps going wrong the same
way says so once, whichever letter or event it's about each time, until a
run goes right (`lib/server/import-runs.server.ts`). A problem with an
alert of its own, such as a Gmail account Google disconnected, is marked
told, so the run's notification leaves it out. A run that went wrong only
because a service was slow or down for a moment is tried again a few minutes
later, and staff are told only if the last try goes wrong too
(`docs/operations.md`, "When a service fails for a while"). A run can be
held for staff to decide on, as a body's import that would change too much
is.

`/staff/admin/scheduled-jobs` shows each job's newest run on a card, and
each job's own page (`/staff/admin/scheduled-jobs/<slug>`) has its button
and every run it keeps. How long runs are kept is in
`lib/jobs/log-retention.server.ts`: never less than the health check's
rule looks back, three scheduled times in a row, so a monthly job's are
kept three months. How a job's page gathers its many
runs is in `docs/staff-pages.md`, "A job's log".

One run of a job goes at a time, whoever starts it, its schedule or a staff
member's press (`runJob()` in `lib/jobs/jobs.server.ts`). A run started
while another is going doesn't go, and keeps no run, as it did nothing.

Each run is a request to the site, which Netlify stops at 30 seconds. So a
job with more to do than that, as the Luma import has, works for its budget
(`JOBS`), keeps its place, and says in its result what's left for the next
run.

A new job needs these eight things. The compiler names each of the first,
second, fifth and sixth that's missing, and a test each of the rest:

- its declaration in `JOBS` (`lib/import-runs.ts`), every field of it: its
  page's slug, schedule and cron, its budget, whether it's called again
  while it has more to do, whether a run can leave work or be routine, the
  keys it needs, and whether it sweeps the notifications. Its result's
  type goes under the same name in
  `JobResults` (`lib/import-run-types.ts`);
- a function that does it inside `asRun()`, which keeps the run and takes
  only that job's result, named in `RUNS` (`lib/jobs/jobs.server.ts`,
  `tests/checks/cron-runs.test.ts`);
- its route, `app/api/cron/<job>/route.ts`, running the same function
  (`app/api/cron/routes.test.ts`, `tests/checks/cron-runs.test.ts`);
- its scheduled function in `netlify/functions/<job>/`, with the same cron
  (`netlify/scheduled.test.ts`);
- how a run of it shows, in `VIEWS` (`Run.tsx`);
- its words: its title (`jobTitles` in `lib/import-runs-copy.ts`), and its
  icon and description (`SOURCES` and `ABOUT` in `ImportJob.tsx`), each
  link of which names the place it leads to, so it shows as a link only
  where the organisation has that place;
- its name in the `import_runs` CHECK, in a migration
  (`netlify/database/check-constraints.test.ts`);
- the organisations that run it, in each one's `jobs`
  (`lib/organisations.ts`; `lib/import-runs.test.ts` fails on a job that
  runs for none).

No code asks which job it has by its name: what differs between jobs is a
field of the declaration, or an entry of one of those tables
(`tests/checks/job-names.test.ts`).

## Errors

What goes wrong outside a job's run is kept, so that it reaches someone
(`errors_seen`, `lib/oversight/errors-seen.server.ts`). The problems a job
reports as it runs are its run's ("Imports", above), not these. Three things
are kept:

- **An error the server throws** in a page, a route handler, a Server
  Action or the proxy, which Next hands to `onRequestError`
  (`instrumentation.ts`,
  https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation).
  A job that fails is one of these too. A job reports the errors it expects
  as problems and carries on, so one that stops it is a bug.
- **A problem reported outside a run**: code that catches an error and
  carries on calls `problem()` (`lib/server/problems.server.ts`), which in a form
  or a webhook has no run to keep it on.
- **An error in a visitor's browser**, which the server never sees, posted
  to `/api/browser-error` by an error page (`app/global-error.tsx`) or by
  a listener for anything else thrown from our own scripts
  (`components/layout/ErrorReporter.tsx`, `lib/browser-errors.ts`).

**One row an error.** Two happenings are the same error when their key
matches: what was running, where, the error's class, and its words with
what varies taken out, so "No politician 4127" and "No politician 4128"
are one (`lib/oversight/error-key.ts`). Where it was is the route's
pattern, never the request's path, which can hold an ID or a token. A Postgres error is
known by its code and constraint, and nothing of its message, which can
quote the value it refused. The key is coarse on purpose. Two bugs sharing
a row are found a day apart, but one bug making a row each time would fill
the list and the inbox.

**Who's told.** Each error to do is a notification, counted beside Errors
("Notifications"). It's emailed when it's new, and at most once a day
while it goes on, with a limit on how many go in an hour. An email holds
the error's words with what varies taken out, never as thrown, as what's
sent to Gmail can't be erased from here. What a browser throws that
doesn't lose the page is kept and never emailed about, as much of it isn't
ours (extensions, in-app browsers), unless its words have earned an email
(`BROWSER_WORDS_EMAILED`). Nothing is kept in development, where the error
is on the screen. Next answers a missing page, a redirect, and a Server
Action posted by a browser on an older deploy itself, without calling the
hook, so none of those is kept.

**What a browser posts is whatever anyone sends.** So the route guards
itself. It takes only a page of the site's own, caps what it keeps, and
keeps only so many new errors from browsers in an hour. Their emails have
an hour's limit of their own, so junk can't use up the server's and hide a
real error, and an email about one says which page, and quotes none of it.

**What people see.** Admins see every error at `/staff/admin/errors`, and
mark one done from its page; happening again moves it back to To do.
Marking it done changes neither when the next email is due nor what it
says. The nightly tidying deletes an error not seen for a month, so one
that's fixed drops off by itself.

The site being down, or a scheduled job that stops running, keeps nothing
here. The health checks (`/api/health`, `lib/oversight/health.ts`) are for
those, read by a monitor outside the site (`docs/operations.md`, "The
health checks"). Two things aren't covered yet:
a check that refuses everyone without throwing, such as a broken spam
check on letters to MPs, and mapping a browser's minified stack trace back
to the source.

## Saved filters

A saved filter is a staff list's filters under a name, for everyone who can
open that list (`saved_filters`, `lib/server/saved-filters.server.ts`, and
`ui/SavedFilters` for how it looks). Politicians, Supporters, Events and the
audit log have them. Anyone who can open a list can update, rename or delete
any of its saved filters. The audit log records each change by the filter's
ID and list, never its name or parameters, which can name a supporter.

A saved filter holds the list's URL parameters (`savedParams()`,
`lib/saved-filters.ts`): the search and every filter, the tab and the sort.
It never holds the page, or who a mailing or broadcast is being chosen for.
The lists that have saved filters (`SAVED_LISTS`) aren't `FILTER_LISTS`
(`lib/stored-filters.ts`), which is the lists a mailing or a broadcast can
be to.

Filters live in the URL, so loading one is a link to its parameters and
`saved=<id>`, which every link in the bar keeps. Nothing is held in the
browser: each page compares its URL with the filter it names to know
whether it's been edited.

A saved filter can hold a value that has since gone, such as a deleted
ask (its list's `filter-problems.server.ts`). The list leaves that value
out, the page says so over the list, and it doesn't count as an edit.

Erasing a supporter takes their exact names, emails, phone numbers and
postcode, ignoring case, out of every saved filter's name and typed
parameters (`docs/data-protection.md`).

## The audit log

Every change made by staff, or by something acting on its own, records who,
what and the details (`audit_log`, written by `logChange()` in
`lib/server/audit.server.ts`). The actor is a staff email, or the name of
what did it, such as `controlai`, `postmark`, `send-mailings` or `google`.
Admins read the log at `/staff/admin/audit-log`
(`lib/oversight/audit-log.server.ts`). An entry is kept for a month. One
that's part of a politician's history is kept while the politician is
(`lib/jobs/log-retention.server.ts`).

### What is logged, and when

Every change to a record about a person or a politician is logged once,
against that record, by whoever or whatever made it, in the same
transaction as the change. So the record's own page can tell its history
(`politicianHistory` in `lib/politicians/records.server.ts`; a supporter's
history comes from the records themselves). A job that changes many
records logs one summary entry for the run, and one entry per record it
changed.

Reading is logged only where the data is personal and leaves the site: each
download of a list of supporters or their blocked addresses.

Each action, and the details logged with it, is declared in `AuditDetails`
(`lib/audit-events.ts`), and `logChange()` takes nothing else. An entry
under a name nothing writes today is declared beside them
(`EarlierAuditDetails`), so the log's pages can read it while it's kept.

Details don't name a supporter. A supporter is given by `id`, and an erasure
by its reference, so the log stays after the person is gone. A blocked
address may be a supporter's, and a download's filters may name one. A
politician's details are public, so theirs are logged in full.

A new kind of change adds its action and details to `AuditDetails`, and
logs itself inside the change's transaction. If it changes a politician,
it names `id` or `politicianId` so `politicianHistory` finds it. If it
blocks or frees an address, it names `address`.

## Staff

Anyone with a pauseai.uk Google account can log in with it, paid or
volunteer (`lib/accounts/google-login.server.ts`,
`lib/accounts/auth.server.ts`). The Google account decides who can log in:
a leaver's is suspended or deleted, so Google won't sign them in. A
session they already have lasts until it ends, or an admin ends it on
`/staff/admin/accounts`.

Google sends people back only to the live site, so a deploy preview's login
goes through it: the live site passes the login on to the preview, signed
with a key only it holds, and the preview logs them in to its own database
(`docs/operations.md`, "Gmail and logging in").

The first login gives an address a staff account (`staff_accounts`), and
what it can open at the organisation it logged in to
(`staff_permissions`, from `newStaff` in `lib/organisations.ts`). Admins
open more for it on `/staff/admin/accounts`, where they can also add
someone before their first login. To limit someone who's staying, untick
what they can open rather than removing the account: after Remove, logging
in again makes a new account.

The staff site is one tree, in `lib/staff-sections.ts`: sections, which
are the sidebar's headings, each with a few parts, its links. The
dashboard (`/staff`) and Your account (`/staff/me`) are outside the tree,
and anyone logged in can open them.

An admin ticks, for each account, the sections and parts it can open at
their organisation (`staff_permissions`, a row for each organisation the
account works in). A section opens every part in it, a part added later
too. An admin is whoever can open Staff accounts. `admin@pauseai.uk`
starts with an account that opens every section, as an ordinary row the
migrations add, and the last admin can't be removed or lose Staff
accounts. A session is the organisation's whose address it was begun at,
so logging someone out everywhere, or removing them, ends their sessions
at that organisation alone.

Every page, download and button names its part when it calls
`requireStaff()`, which can't be called without one. Someone who can't
open the part gets a page at the same address naming the part they'd need
and the admins who can tick it (`forbidden.tsx`, beside the signed-in
pages' layout). A button used on pages in two parts names the part of what
it changes: a note on a supporter needs Supporters' people, one on a
politician Politicians'; a politician's address needs Addresses to fix to
unblock, any other Blocked addresses. `canOpen()`, and `canOpenSql()` for
a query, say whether someone can open a part, for the sidebar, the pages
and who a notification is for. `tests/checks/staff-auth.test.ts` checks
every page and download names its folder's part. The `permissions`
storyboard section checks that a new account opens only the dashboard,
Your account, Press and Asks, and that none of those holds a supporter's
name or email.

A page shows the same to everyone who can open it. So what a supporter
wrote stays in Supporters: their name and words on their letter to their
MP show only on the Supporters pages. On a politician's page and in
Correspondence, and its download, the letter says "Constituent wrote",
with its campaign, date, status, the politician's replies and a link to
the letter's page, and searching Correspondence by name doesn't find the
supporter. A campaign's letter always goes to the writer's own MP, so
"constituent" is always true.

A new page in the sidebar is a part in `lib/staff-sections.ts`, with its
name in the shell's copy and its icon, and needs no migration: whoever has
its section ticked can open it at once. Its link shows a "new" tag for a
few days after each person first sees it, with nothing else to do
(`lib/accounts/nav-seen.server.ts`). A part whose entry gives the day it
went live (`added`) is new to a new account for its first days too.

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

Something that needs staff is a notification (`notifications`), kept open
until it's no longer true: replies to answer, a job that failed. It shows
as a strip at the top of its page, is counted in the sidebar, and is
emailed.

The words, as the pages say them and as the code names them:

| On the pages               | In the code                                  | What it is                                                                                                                                                                     |
| -------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A notification             | `notifications`, a row                       | Something that needs staff, open till it's no longer true                                                                                                                      |
| A kind                     | `NotificationKindName`                       | What sort of notification: replies on a mailing, a failed job. Each is declared in `lib/email/notification-kinds.ts`                                                           |
| A part of the site         | a part, `NotificationPartId`                 | A part of the staff site's tree (`lib/staff-sections.ts`), such as Broadcasts or Scheduled jobs. Each kind belongs to one. The "i" beside each on Your account lists its kinds |
| Watching, Watch            | `watchers`                                   | Following one mailing, campaign, broadcast or conference, by pressing Watch or by making, sending or answering it. Its notifications are then the watcher's                    |
| Notified about All, on All | deals with, `deals_with`                     | Taking on a whole part of the site: every notification in it is yours. "Deals with" is the code's name for being on All                                                        |
| All, unticked              | no `deals_with` row                          | Only the notifications that are yours anyway: about what you watch                                                                                                             |
| Yours, counted in orange   | a notification is someone's (`WHO`, `yours`) | A notification is yours if you're on All for its part, you watch what it's about, or it's your own Gmail. Others' are counted in grey                                          |
| Email, ticked              | no `not_emailed` row                         | Whether your notifications in a part are emailed to you too                                                                                                                    |

**Opening and ending one.** A feature opens a notification with `notify()`
(`lib/email/notify.server.ts`), which emails it once to the staff it's for
("Who's emailed", below). What the notification is about is a column
with a foreign key. What no table holds, such as a job's name and counts,
is in `facts`, whose type takes no one's name or address.

Each kind is declared in `NOTIFICATION_KINDS`
(`lib/email/notification-kinds.ts`), with a comment saying what it is and
when it ends. The feature that opens it says when it's still true, and
gives its words (`OpenKind`), one set that's the same on the strip and in
the email. One job sweeps them for each organisation: it ends those that
are no longer true and tries again the emails that failed
(`sweepNotifications`). It's the one of the organisation's jobs that can
sweep and runs most often (`sweeperOf()` in `lib/import-runs.ts`): the
sending, every quarter hour, for PauseAI UK, and the nightly tidying for
Safe AI Alliance US, which doesn't run the sending.

**Where it shows.** The sidebar counts what waits beside each part: orange
for the staff member's own, grey for others'. Each notification is a strip
at the top of its part's list. A kind whose page lists them declares so,
and shows no strip. A strip's button never goes to the page it's on. The
page's frame draws the strips, from the kinds the page names, so no page
can leave one out or say the same in words of its own
(`docs/code-rules.md`, "Pages").

**Whose it is.** A notification is someone's only while they can open its
part, and then if one of these holds:

- they're on All for its part;
- it's about a mailing, campaign, broadcast or conference they watch
  ("Watching", above). A WhatsApp template's news is for the watchers of
  each broadcast on it, and a politician's address blocked for those who
  watch a mailing or campaign with letters held for the address;
- it's their own Gmail that was disconnected, which is only ever its
  owner's.

Someone is always on All for each part: a change that would leave a part
with nobody is refused, whether to what someone's on All for, their
permissions or their account's removal (`leavesNobody` in
`lib/accounts/deals-with.server.ts`). Someone is offered only the parts
they can open.

**Who's emailed.** Each person ticks, for each part, whether it's emailed
to them, and an admin can on their page; unticked is a row in
`not_emailed`. A notification goes in one email to all the staff it's for
but those who asked not to be emailed about its part. A Gmail's is always
emailed to its owner.

## The public site's content

The rest of the site is content more than data: people's stories, local
groups and their pages, blog posts, the board (`lib/content/`). Two things
aren't. Events are Luma's: the public pages read its calendar live, and
the copy the import keeps is for the staff interface. Press coverage is
rows in the database ("Press", below).

**A group** has a page of its own, in the Groups menu. A local group is a
place's (`lib/content/pauseai-uk/local-groups.ts`), with a pin on the home page's map.
An affinity group is of people with something else in common, such as
parents or teachers (`lib/content/pauseai-uk/groups.ts`), and has no place. Every
group's page is the same component with the group's content
(`lib/content/pauseai-uk/group-pages.ts`), and lists the group's events from the
calendar: a local group's by its place's words in an event's name or address,
the same words the Luma import tags an event with its place by
(`lib/content/pauseai-uk/place-words.ts`), an affinity group's by its name in
the event's. To add a
group, add it to its list and its content, and a `page.tsx` for its path;
for a local group, add its link to the menu too (`components/layout/Nav.tsx`).

### The signatories API

`GET /api/signatories` is public, for other tools such as campaign CRMs
that want to know which parliamentarians signed our letters
(`app/api/signatories/route.ts`). It answers a JSON list of whoever has
signed the letter's ask in the database ("Asks", above), sorted by name,
never the test MPs, and caches for an hour. `?campaign=` picks the
letter, by its page's slug:

- any campaign with a page whose row has an ask, such as
  `regulate-letter-pm`, the letter to the Prime Minister (its ask is
  `frontier-ai-letter`), which is also what it gives without
  `?campaign=` or with an empty one, for the list on `/campaigns`;
- `dear-sir-demis-2025`, the letter to Sir Demis Hassabis
  (`deepmind-letter`), which has a page but isn't a campaign. Its
  organisations aren't in it.

Any other slug, or a campaign without an ask, is a 404. Each entry has:

- `name`, such as "Baroness Kidron".
- `party`, as we hold it.
- `constituency`: an MP's or devolved member's seat, or empty for a peer.
- `house`: `commons`, `lords`, `scottish-parliament`, `senedd`,
  `ni-assembly` or `other`.
- `memberId`: the UK Parliament's ID for an MP or peer, as in
  `https://members.parliament.uk/member/<memberId>`, so another tool can
  match them without going by name. It's the official ID the nightly
  import from Parliament keeps ("Notable people and politicians", above).
  It's null for a devolved parliament's member, whose official ID is their
  own parliament's, and for an MP or peer we hold no ID for, such as one
  who had left before the import first matched them.

### Press

The coverage `/press` lists is rows of `press_coverage`, each under its
outlet (`press_outlets`). Staff add, edit, remove and put back pieces on
the Press page (`/staff/outreach/press`, `lib/press/`), and the audit log
keeps each change.

The press survey, a nightly job, searches Google News for our name and
keeps each piece it finds (`press_finds`). It reads the article where it
can, and asks Claude whether the piece is about us. A find that may be
ours waits on the Press page until staff add it to `/press` or remove it,
and a notification counts those waiting ("Notifications", above).

Each news site the survey meets gets a tier, once (`press_sources`,
`lib/press/sources.ts`), from UK national news down to what isn't
independent journalism, whose finds go straight to Removed. So does a find
known only by its headline, if Claude says it isn't ours, the headline
doesn't name us, and its site isn't worth more. A headline alone misses
much of our coverage, so such a find from a site worth more waits for
staff.

On the Press page, a detail of a piece that can't be checked, such as its
date or who it quotes, is left blank or said in its note as unchecked,
never guessed.

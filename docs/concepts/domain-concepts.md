# Domain concepts

The things the site's features are built from: what each is, why it's the
way it is, and how to add another of its kind. A new feature uses these, or
adds to one, rather than making its own. A new kind of email, for example,
is a new purpose of the one email concept, not a second email system.

This doc has the concepts the rest build on. The others are in a doc for
each subject:

| Doc                               | Its sections                                                                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| This one                          | A full history of everyone; Notable people and politicians; Asks; Campaigns; The public site's content; The signatories API; Press |
| `docs/concepts/letters.md`        | Letters; Letters through the letters inbox; How a copy went; Mailings to politicians; Old letters; One-off emails; Email           |
| `docs/concepts/broadcasts.md`     | Broadcasts to supporters; The waiting room                                                                                         |
| `docs/concepts/supporters.md`     | Supporters; Form entries; Phone numbers                                                                                            |
| `docs/concepts/consent.md`        | Whether we'd contact someone; Opt-outs; The contact preferences page; CiviCRM                                                      |
| `docs/concepts/events.md`         | Events and their owners; The questions an event asks; Conferences                                                                  |
| `docs/concepts/staff-and-jobs.md` | Staff; Watching; Notifications; Saved filters; The audit log; Imports; Errors                                                      |

What each module does, step by step, is in the comments on its code. Where
code goes is in `docs/code-structure.md`, whose "Feature folders" says
which staff feature holds each concept.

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
  MP's office, are kept whole, as the site relays them
  (`docs/concepts/letters.md`, "Letters"). They can show the supporter's
  political opinions and personal circumstances, so they show only on the
  Supporters pages (`docs/concepts/staff-and-jobs.md`, "Staff"), and erasure
  deletes them.
- Letters sent before the letters inbox have their text too, copied once from
  Airtable's copy or the one Bcc'd to the policy team
  (`docs/concepts/letters.md`, "Old letters").
- A letter PauseAI sends a politician, and their reply, are kept in full,
  since they're our own words and a public figure's answer in their public
  role.
- Every other thread with a politician in the policy team's mailboxes is
  kept in full too (`docs/concepts/letters.md`, "One-off emails").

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

**Salutations.** A salutation, the words after "Dear", is made by a rule from
what the politician's body lists (`lib/politicians/salutation.ts`), and staff
can correct it, saying why. An import never changes a salutation staff set by
hand. If the body's list gives the person a different title, the import says
so, for staff to check.

Some lists give no title: the Scottish Parliament's and the Senedd's never do,
and the Northern Ireland Assembly's sometimes doesn't. The rule then uses Mr
or Ms, from the gender in the list, or in Wikidata if the list has none.
Gender is read only for that, and never kept. A title in the Assembly's list
that the rule doesn't know, such as "Rev", is kept as listed.

Where they come from:

- **Each body's own list**, imported nightly
  (`lib/politicians/imports.server.ts`, and
  `lib/politicians/import-changes.ts` for what an import would change):
  Parliament's, both Houses, and the Scottish Parliament's, the Senedd's and
  the Northern Ireland Assembly's. Each politician keeps the ID their body
  gives them (`politicians.official_id`), and is matched by it. What each body
  is, from its list to its import's own steps, is its definition
  (`lib/politicians/bodies.ts`, `lib/politicians/body-imports.server.ts`). An
  import is held for staff to apply or discard if it would change many
  politicians at once, or rename anyone. It's held too if it would give an MP
  a constituency that isn't spelt as the official list has it, as no postcode
  would then find them.
- **A politician's email** is changed by an import only when their body used
  to list it and no longer does. It then becomes the one the body lists now.
  So an address staff found, such as a Lord's own, stays. The House of Lords'
  shared inbox, which most Lords list as their only address, is never anyone's
  (`SHARED_INBOXES` in `lib/politician-houses.ts`). Staff set an email by hand
  saying why, and the old address stays theirs, for linking emails
  (`docs/concepts/letters.md`, "One-off emails").
- **Airtable's UK Parliamentarians**, which the policy team kept, isn't
  read. A politician who was in it keeps that record's ID (`airtable_id`),
  and the salutation, markers and notes copied from it.
- **Test MPs** are fixed, each found by a test postcode and each standing
  for one case, such as an MP who has signed, or one whose email bounces
  (`lib/politicians/test-mps.ts`). A new case that a person would see gets
  a new test MP.

Only an MP in office in the Commons is found by postcode. Writing to anyone
else would need a way to find them (a region for an MSP, a list for peers).

**Counting their emails.** The politicians list and a politician's page show
the same counts of emails to and from them, and the same first and last
activity, because one piece of SQL works them out for both
(`lib/politicians/email-counts.server.ts`, and `POLITICIAN_ACTIVITY` in
`lib/politicians/records.server.ts`). A message is from them when it's from
their office: an address of theirs, one on a domain of their own, or any
parliament's address.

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
campaign. The database refuses any change to a version once it's published.
The letter is a mailing's (`lib/mailings/doc.ts`), with fields and parts only
for MPs who stand somewhere on an ask (`docs/concepts/letters.md`, "Who a part is
for").

Supporters start from the latest published version, and the campaign isn't
open until there is one. A letter keeps the version it started from
(`campaign_letter_id`) and the draft the supporter was given (`draft`), so the
site can measure how much they changed. The form says only which version it
began with, and the server fills in the draft again itself.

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

## The public site's content

The rest of the site is content more than data: people's stories, local
groups and their pages, blog posts, the board (`lib/content/`). Two things
aren't. Events are Luma's: the public pages read its calendar live, and
the copy the import keeps is for the staff interface. Press coverage is
rows in the database ("Press", below).

**A group** has a page of its own, in the Groups menu. A local group is a
place's (`lib/content/pauseai-uk/local-groups.ts`), with a pin on the home
page's map. An affinity group is of people with something else in common, such
as parents or teachers (`lib/content/pauseai-uk/groups.ts`), and has no place.
Every group's page is the same component with the group's content
(`lib/content/pauseai-uk/group-pages.ts`), and lists the group's events from
the calendar: a local group's by its place's words in an event's name or
address, which are the words the Luma import tags events by
(`lib/content/pauseai-uk/place-words.ts`), an affinity group's by its name in
the event's. To add a group, add it to its list and its content, and a
`page.tsx` for its path; for a local group, add its link to the menu too
(`components/layout/Nav.tsx`).

### The signatories API

The signatories API is public, for other tools such as campaign CRMs that
want to know which parliamentarians signed our letters. It answers a JSON
list of whoever has signed the letter's ask in the database ("Asks", above),
sorted by name, never the test MPs, and caches for an hour:

- `GET /api/signatories`: the letter to the Prime Minister, for the list on
  `/campaigns` (`app/api/signatories/route.ts`).
- `GET /api/signatories/<slug>`: a letter by its page's slug
  (`app/api/signatories/[letter]/route.ts`). It's any launched campaign for
  something to sign, one with a page, a published letter and an ask of the
  `letter` kind, such as `regulate-letter-pm`, the letter to the Prime
  Minister (`frontier-ai-letter`). Or it's `dear-sir-demis-2025`, the letter
  to Sir Demis Hassabis (`deepmind-letter`), which has a page but isn't a
  campaign. Its organisations aren't in it.

Any other slug is a 404, such as a campaign staff are still preparing, as
who has signed it isn't public yet, or one for an event. Each entry has:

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

The press survey, a nightly job, searches Google News for our name and keeps
each piece it finds (`press_finds`). It reads the article where it can, and
asks Claude whether the piece is about us. A find that may be ours waits on
the Press page until staff add it to `/press` or remove it, and a notification
counts those waiting (`docs/concepts/staff-and-jobs.md`, "Notifications").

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

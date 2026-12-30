# Data protection

What personal data the site holds, why, under which condition, who processes
it, how long it's kept, and how someone gets it erased. This is the record of
processing (UK GDPR Article 30) and, in "Assessment", the impact assessment
for the supporters data. The public side is the privacy policy at `/privacy`
(`app/(sites)/pauseai-uk/(site)/privacy/_components/PrivacyPolicy.tsx`).

The data controller is Safe AI Alliance Ltd, trading as PauseAI UK.

This record is PauseAI UK's. The site also serves March to Freeze AI, whose
data is kept apart from PauseAI UK's and is in a section of its own, "March to
Freeze AI", below.

## The rule

**A change that touches personal data updates this record and the
privacy policy in the same change.** That's any new field about a person,
source, processor, use or retention. A plan for such a
change (`plans/`) says what it does to this record, to the policy and to
erasure before anything is built. A pull request that adds a table or
column about a person without a change here isn't done. A table that
holds something of a supporter also says so in erasure's register
(`lib/erasure/personal-tables.ts`), with what erasing them does to it,
which a check holds every new table to.

## What we hold

Each section is one kind of data, and says:

- **What** we hold.
- **Why** we hold it.
- **Condition**, its lawful basis under UK GDPR, with the Article 9 condition
  where the data is special category.
- **Where** it's held: the tables, and anywhere outside the database.
- **Kept**, for how long.

### Letters to MPs

**What:**

- Sender's name, email, the first line of their address and postcode, the
  campaign, the MP, the subject, the letter as sent and the draft the form
  started from (with the share of the letter that's the sender's own words),
  the status and events (queued, sent, bounced, relayed), the consent
  checkbox;
- the sender's proxy, an address on the letters inbox named from their name
  (`jane.smith`), keyed by their email;
- every message the MP's office and the sender send each other through the
  proxies, whole.

**Why:** To send the letter from a proxy, so the MP never gets the sender's
email address, relay the replies both ways (telling the MP's office when the
sender's address stops working), and show staff what happened. The first line
of their address is also filled in for them when a later link to write to
their MP opens a campaign's form (Supporters, below). The send log
(`email_sends`) keeps each email's subject and From address, for the list of
sent emails only admins see.

**Condition:**

- Legitimate interests (running the campaign the person took part in);
- the consent checkbox for contact about events;
- Article 9(2)(d) for the political opinion the letter shows (below).

**Where:** `letters`, `letters_from_supporters` (`draft`, `letter`),
`proxies`, `form_entries`, `letter_events`, `letter_relays`, `email_sends`,
`letter_replies` (each message in Netlify Blobs); the letters inbox in Gmail.

**Kept:** Until erased on request; the nightly backup archives the kept
messages in R2 for 30 days. A letter's row in the send log stays after
erasure, as a record that a letter went to that MP, with its `from_address`,
which can contain the supporter's name, and `subject`, which they may have
written, blanked. Nothing is copied to Airtable.

### Letters sent through pauseai.info's earlier form

**What:** (July 2025 to October 2026): sender's name, email and postcode, the
campaign, the politician, the subject, when it was sent, the consent box
(blank, before 23 September 2026, when writing counts as a yes to PauseAI UK
Updates), and the letter's text, with the form's text it was written from and
the share of the letter that's the sender's own words. Not "Attending
Parliament 23 June 2026". Then the email as sent from the policy team's
mailbox (its Message-ID and Gmail thread, not a second copy of its text), and
every later message in its thread, whole.

**Why:** So each sender is one supporter with the rest of what they've done
with us, staff can read what each letter said and what the politician
answered, and later replies join it.

**Condition:** As letters to MPs. The senders gave these to PauseAI for the
letter; they're copied once from Airtable's "Web form emails" and the policy
team's mailbox.

**Where:** `letters_from_supporters` (with `airtable_id`, `letter`, `draft`,
`own_words`), `form_entries` (`web-form`), `letters`, `email_sends`,
`letter_events`, `letter_replies` (each message in Netlify Blobs).

**Kept:** Until erased on request, like any letter. The record stays in
Airtable, which erasure reaches by hand (below).

### Letters sent by Postmark before the letters inbox

**What:** (October and November 2026): as letters to MPs. Each went from its
own address on `letters.pauseai.uk`, with a copy Bcc'd to the policy team's
inbox (`POLICY_INBOX`), and its text is kept from that copy, where one is
held.

**Why:** So staff can read what each letter said.

**Condition:** As letters to MPs.

**Where:** `letters_from_supporters` (`letter`).

**Kept:** Until erased on request.

### One-off emails

**What:** Threads with a politician that aren't a letter of a campaign or
mailing: Joseph's own emails, a volunteer or constituent copying policy@, a
politician writing to us. Each message of the thread whole, whoever wrote it,
with its account, Gmail IDs, Message-ID, sender, recipients, subject and time,
the addresses and names in the mail it quotes, and the politician and
supporter its addresses match. Volunteers' and constituents' messages can show
their political opinions and personal circumstances.

**Why:** To see everything said to and by a politician, across the mailboxes
it arrived in.

**Condition:** Legitimate interests; Article 9(2)(d) for the political opinion
a message shows (below). A politician's own messages are a public figure's in
their public role.

**Where:** `one_off_threads`, `one_off_messages` (each message in Netlify
Blobs), `one_off_thread_people`; the mailbox it was read from.

**Kept:** Until erased on request: erasing a supporter deletes every message
with their address on it or in what it quotes, and its blob, keeping its Gmail
ID and a hash of its Message-ID (`one_off_erased`) so that it isn't kept
again. A thread's subject stays while the thread holds someone else's message.
Staff without `supporters` see the name and text only of threads where
everyone on them, as sender or on To or Cc, is a politician, on a parliament's
domain or at PauseAI.

### Mail that matches nothing, in policy@ and the group's archive

**What:** Its Gmail ID, so that it's reported once, and its sender's address
and subject, which its notification to staff lists on the page and in its
email.

**Why:** To notice a kind of mail that should have been kept, and widen the rule.

**Condition:** Legitimate interests.

**Where:** `unmatched_mail`.

**Kept:** Gmail IDs, kept. The sender and subject until staff dismiss the
notification, or the sender is erased.

### March sign-ups

**What:** Name and email, a phone number in international format, and as given
a postcode, the box to hear from us by email and phone, the `utm_source` of
the link they came by, and whether Luma took them for each event the form
registered them on. One made for our march on March to Freeze AI's site, whose
form offers it ("March to Freeze AI", below), is ours, kept the same way, and
never that organisation's. So is one made there by someone in the UK for no
march, to be told of one near them (`march-interest`), which registers them
for no event. The form is on our own page for the march too. One made there
for a march in the US, or from outside the UK to be told of one, is March
to Freeze AI's, and none of it is kept as ours. The form says whose each is,
and links to that organisation's privacy policy.

**Why:** To run the march (local groups, campaigns by constituency), to text
the number about our events, and, where they ticked the box, to tell them
about our campaigns.

**Condition:**

- Legitimate interests (running the march they signed up for);
- the box, consent to hear from us;
- Article 9(2)(d) for the political opinion signing up shows (below).

**Where:** `form_entries` (`march-2026-11`, `march-2027-04`,
`march-interest`), `form_entry_luma`.

**Kept:** Until erased on request.

### Conference sign-ups

**What:**

- Name and email, a phone number in international format, the box to hear from
  us, for someone who ticked a lobby of Parliament whether they live in the
  UK, and if so their postcode and the first line of their address, the
  `utm_source` of the link they came by, the days they ticked and whether Luma
  took them for each;
- whether they asked for a bed;
- any access needs they told us of;
- for someone who asked for a bed or a place that needs approval, their
  answers about themselves (that they're 18 or over, how they've been involved
  with PauseAI, why they're concerned about AI, and why they want to come);
- whether they want to come to the march, a Yes signing them up for it as the
  march's own form does;
- where their request for a bed stands and who decided it;
- for someone whose bed is approved, the hash of their link to the
  accommodation form, and from that form the nights they chose, an emergency
  contact's name and number, who they'd like to stay with, any access needs
  for their room, and that they'll definitely come;
- a note by staff.

**Why:**

- To run the conference: to register them on Luma for the days they chose,
  giving Luma their name and email and, for an event that asks, their postcode
  and the first line of their address;
- to decide who gets the limited places and beds;
- to meet access needs;
- to book beds, and to reach someone for them in an emergency while they stay;
- to text the number about our events;
- and, where they ticked the box, to tell them about our campaigns.

**Condition:**

- Legitimate interests (running the conference they signed up for);
- the box, consent to hear from us;
- Article 9(2)(d) for the political opinion signing up shows (below);
- for access needs, which can be health data, Article 9(2)(a), their explicit
  consent, given by telling us of them so that we can meet them. The emergency
  contact is someone else's name and number, which they give us: legitimate
  interests, that person's and theirs, in being reached if something happens.

**Where:** `form_entries` (`pausecon-london-2027`), `form_entry_luma`,
`conference_signups`. The answers and access needs go to no one outside the
site: not Luma, a venue or a hotel. Staff who see supporters can download
every sign-up, answers and all, as a spreadsheet to book beds; it goes to the
staff member running the stay, never the hotel.

**Kept:** Until erased on request. A downloaded spreadsheet is deleted once
the conference is over.

### Paper sign-ups

**What:** Name and email, a phone number in international format, and as given
a postcode, the date and place they were collected, and whether Luma took them
for each event an import of the forms is linked to. A CSV of the forms, which
is not kept, and whose other columns go nowhere.

**Why:** To run the event they signed up for, to know who signed up while
flyering, and to tell them about our campaigns, by email and, with a number,
by text.

**Condition:**

- Legitimate interests (the event they signed up for);
- signing the form, consent to hear from us, as it has no box;
- Article 9(2)(d) for the political opinion signing up shows (below). The
  paper form has no wording of its own: volunteers make clear while canvassing
  that signing it joins our mailing list.

**Where:** `form_entries` (`paper-signup`), `form_entry_luma`,
`signup_upload_entries`; `signup_uploads` holds the import itself, with where
collected, which shouldn't name anyone.

**Kept:** Until erased on request. The upload's counts stay after erasure,
with nothing about the person.

### WhatsApp community members

**What:** The profile name and number of each member of our WhatsApp
community, or of one of its local groups, as an admin exports them, which
groups they were uploaded from and when, and the town on their row of the
file. A CSV of them, which is not kept, and whose other columns go nowhere.
The hash of every number of a supporter who was erased.

**Why:** To know who is in our community and its local groups, roughly where a
local group's members are, and to send them our newsletter by text; the hash,
so that a group's next upload doesn't add an erased person again.

**Condition:** Consent: before joining, each person talks to an admin in the
community's waiting room and agrees to be messaged. Article 9(2)(d) for the
political opinion joining shows (below).

**Where:** `form_entries` (`whatsapp-community`), `signup_upload_entries`;
`signup_uploads` holds the upload, with the group's name and town, which
shouldn't name anyone; `whatsapp_erased`.

**Kept:** Until erased on request. The upload's counts stay after erasure,
with nothing about the person, and the hash of each of their numbers.

### Bulk uploads

**What:** The email of each person on a list from somewhere else, which staff
import, and as the file gives them a name, a postcode and a town; what staff
say the list is, and the day it was imported, which its entries are dated. A
CSV of them, which is not kept, and whose other columns, a phone number's
among them, go nowhere. The hash of every email of a supporter who was erased.

**Why:** To email them PauseAI UK Updates. An entry holds no number, so it's a
yes to nothing by text or call; the hash, so that a later bulk upload doesn't
add an erased person again.

**Condition:** Each entry is kept as a yes to PauseAI UK Updates by email. The
site doesn't check where or how each person agreed, and keeps only what staff
say the list is. The yes never beats an unsubscribe, however old, as an entry
is dated the day it was imported, not the day the person agreed
(`stop_always_wins`). Someone with "No bulk emails" stays stopped, and isn't
emailed how to lift it, as someone on a paper sign-up is.

**Where:** `form_entries` (`bulk-upload`), `signup_upload_entries`;
`signup_uploads` holds the import itself, with what staff say the list is,
which shouldn't name anyone; `email_erased`.

**Kept:** Until erased on request. The upload's counts stay after erasure,
with nothing about the person, and the hash of each of their emails.

### The WhatsApp waiting room

**What:** The number and WhatsApp profile name of each person who asked to
join our community by messaging our number, or who wrote to it without
answering a text of ours, every message between us, where they came from, the
check's verdict and why, who let them in or dismissed them and when, who last
answered them and when, and who last opened a chat with them in their own
WhatsApp and when; for those let in, a form entry with their name,
number, and the postcode and email they gave.

**Why:** To keep bots out of our community, to send those let in its link, to
know who joined and from where, to send them our newsletter by text, and to
answer those who write to our number.

**Condition:** Consent, given by joining, as the page and our first message
say, for the newsletter by text, and by email for an email given in the chat;
legitimate interests for the check (keeping bots out), and for a message that
answers no text of ours (answering people who write to us). Article 9(2)(d)
for the political opinion asking to join shows (below).

**Where:** `waiting_room`, `waiting_room_messages`, `form_entries`
(`whatsapp-join`).

**Kept:** Until erased on request.

### Politicians

**What:** Name, salutation, email, party, constituency, country, notes,
whether in office and why they left, the ID their body gives them, their
answers to our asks and whether staff marked them as asked, and PauseAI's
emails to them (when, which mailing, whether personalised, and their text
where it was read from Gmail), with which staff member sent an answer to a
reply of theirs from its letter's page, and who marked a reply as needing
nothing. Their other addresses, to know their emails: those their body lists,
those staff add (a personal address among them, who added it and when), the
domains of their own, and their office's, worked out from the threads it's in,
which is often a member of their staff's work address at Parliament. An MSP's
or Senedd member's gender is read from Wikidata, by the ID their body gives
them, only to make their salutation, and never kept; so is whether a member is
Sir or Dame, only to check their salutation.

**Why:** To campaign at them.

**Condition:** Legitimate interests; public figures in their public role.

**Where:** `notable_people`, `politicians`, imported nightly from each body's
public list of its members (Parliament's, the Scottish Parliament's, the
Senedd's, the Northern Ireland Assembly's), and the markers and salutations
copied from Airtable; their notes from Airtable, in `notes`, written by
Airtable; `letters_from_pauseai`, copied from Airtable; `letter_answers`, and
`dealt_by` in `letter_replies`; `politician_addresses`, `politician_domains`;
the text in `mailings` (`imported_text`) and `letters_from_pauseai`
(`own_text`, `merge_values`); `ask_statuses`, kept here, and those of
ControlAI's letter and statement, from controlai.org.

**Kept:** Kept, marked when they leave office.

### Mailings to politicians written on the site

**What:** The filter that chose the recipients, the subject, letter and files,
who wrote it, and whose name and account it's from; for each recipient, a
PauseAI letter with the values of its merge fields and the answers to asks
that chose which parts they got, its status and why it was skipped.

**Why:** To write to many politicians at once, and see what happened.

**Condition:** As for "Politicians", above.

**Where:** `mailings`, `mailing_attachments`, `letters_from_pauseai`
(`merge_values`).

**Kept:** Kept with the rest of the history.

### Replies to PauseAI's letters

**What:**

- Each later message in a letter's thread, whole: the politician's reply, or
  our answer, with its sender, subject and when;
- a bounce's address and reason;
- that an automatic reply came.

**Why:** To see what politicians said, and answer them.

**Condition:** Legitimate interests; public figures in their public role. A
reply may mention a constituent: it's kept, as part of what the politician
said.

**Where:** `letter_replies` (the message in Netlify Blobs), `email_problems`,
`letter_events`; the sender's Gmail.

**Kept:** Kept with the rest of the history; the nightly backup archives them
in R2 for 30 days.

### Broadcasts to supporters written on the site

**What:**

- The filter that chose who, the subject and words, who wrote it, and whose
  name and account it's from;
- for each recipient a copy with the address or number, name, place and merge
  values (their name, and their MP's name and constituency, found from the
  postcode that places them), the conditions they met that chose which parts
  of its words they got (the campaigns they wrote to their MP in, the events
  they're going to, and where their MP stands on the asks the words turn on,
  from the MP's public record), the topics it went under, the hash of its
  unsubscribe link's token, and its Message-ID, its status and why it was
  skipped, and what its provider reported (delivered, read, failed, replied,
  opted out);
- WhatsApp templates and their variants, with who made each, and the place or
  picture each variant's header shows in a broadcast;
- numbers WhatsApp couldn't deliver to, which texts skip for two months.

**Why:** To write to many supporters at once, those who said yes to it, and
see what happened.

**Condition:** The yes they gave, by the Consent filter's topic, checked again
by `contact_permission()` and CiviCRM's `checkSuppression` just before each
copy goes.

**Where:** `mailings`, `broadcast_messages`, `broadcast_message_events`,
`whatsapp_templates`, `whatsapp_template_variants`, `broadcast_headers`,
`text_pictures`, `whatsapp_unreachable`.

**Kept:** Kept with the rest of the history. Erasure deletes the copy's
address, name, place and values, keeping that one was sent, so the broadcast's
counts stay true, and the send log's rows of each copy; a copy not yet sent is
skipped. Erasure deletes that a number of theirs isn't on WhatsApp. Emails go
by Gmail or Postmark's broadcast stream; texts by Meta's WhatsApp Cloud API, a
processor of the number, the words, and whether it was delivered and read.
Each address or number is sent to Global's CiviCRM by `checkSuppression`
before it goes (below).

### Replies to broadcasts

**What:**

- Each reply to a copy of an email broadcast, whole, read from the Gmail inbox
  it went from, and each message to our WhatsApp number answering a text, its
  words, as WhatsApp's webhook gives them, and for one that's more than words,
  what it was and the words it came with (a photo's caption, a reaction's
  emoji, a place's name, address and where it is, a contact card's name,
  numbers and email addresses, which may be someone else's), never its files:
  its sender, subject, when, whether a machine sent it, and what staff made of
  it (an opt-out, nothing to do, or answered), who and when;
- staff's answers to it: the words, who sent it and when, and Gmail's or
  WhatsApp's IDs for it, an answer written in the mailbox's Gmail read from
  it, its words without what it quotes;
- the emoji staff put on a reply to a text, who and when, and when it was
  taken away. A WhatsApp message that answers no text is kept in the WhatsApp
  waiting room, below.

**Why:** So a reply asking us to stop is honoured, and staff can see and
answer what supporters say.

**Condition:** Legitimate interests (answering people who write to us), and
legal obligation for one that's an opt-out.

**Where:** `broadcast_replies` and `broadcast_answers`, and the message in
Netlify Blobs.

**Kept:** Erasure deletes their replies, our answers and the messages; the
copies in hello@'s Gmail are deleted by hand; an opt-out made from one is
kept, as every opt-out is.

### Staff members' Gmail

**What:** The refresh token Google gave, encrypted, when it was connected, the
name it sends as, and where reading the mailbox got to.

**Why:** To send mailings from it and read the replies.

**Condition:** Legitimate interests; the staff member connects it.

**Where:** `gmail_connections`, at the organisation it's connected at.

**Kept:** Until they disconnect or are removed from that organisation, which
deletes the token.

### Luma registrations, hosts and contacts

**What:** Name, email, which events they registered for and with what status,
which of our events they host, a phone number, and a postcode and the first
line of their address where the event asked, `utm_source`, when they followed
the calendar and when Luma last listed them as a contact; and where each of
our events is, as Luma gives it, which for one whose location Luma shows only
to those registered may be a host's home, kept for staff and never shown on
the public site.

**Why:**

- To know who comes to our events and to run them, which includes writing to
  those going to an event about it (an event message, below), and who runs
  each event, linked to their supporter;
- the postcode to find their MP, and the first line of their address to fill
  in when they write to that MP (Supporters, below);
- to tell people about events near them, in a broadcast (above).

**Condition:** Article 9(2)(d), as members and people in regular contact
(below); legitimate interests for running events.

**Where:** `luma_people`, `luma_guests`, `luma_event_hosts`, `luma_events`,
copied every 5 minutes from Luma.

**Kept:** Until erased on request, when their Luma ID goes in `luma_erased` so
they're never copied back. A guest gone from Luma's list, or an event gone
from the calendar's, is marked removed and kept; a host no longer listed is
deleted. An event's place stays when its host is erased, as it's Luma's and
the import copies it again.

### UK chapter contacts in CiviCRM

**What:**

- The members: each contact Global's CRM has in the UK chapter: its contact
  ID, Airtable ID and email address;
- its name, city, postcode, phone number, when it joined PauseAI and what it
  said on the join form it wanted to do;
- whether it's on the UK newsletter and volunteer lists, its "No bulk emails",
  "Do not email", "Do not phone", "Do not SMS" and hold, and when we saw each
  change.

**Why:**

- To know who in the UK has joined PauseAI, and what they want to do;
- to call or text those who chose to volunteer about volunteering;
- to send only to those who said yes and haven't stopped, as the joint
  controller agreement asks;
- so a contact whose address we have from nowhere else is a supporter too.

**Condition:** Article 9(2)(d), as members (below), and the joint controller
agreement with Stichting PauseAI.

**Where:** `civicrm_contacts`, copied hourly from CiviCRM's chapter contacts API.

**Kept:** Until erased on request; a contact a pull no longer returns is
marked gone and kept, and its details are no longer used. An erased person's
contact IDs stay in `civicrm_erased`, so the import never copies them back.

### Supporters

**What:**

- The link between a Luma user, a form entry (such as a letter's sender) and a
  member with the same email, or the same phone number;
- roughly where each is, a place and a nation, from their newest postcode,
  else a city they gave, else their newest event that isn't a big day or
  online;
- the constituency of the postcode that places them, for their MP;
- the first line of their address, from each form entry or Luma registration
  that has it, shown to staff on their page with where it came from.

**Why:**

- So staff see one person, not two records;
- to find supporters near somewhere, to invite them to things there;
- so a link to write to their MP, in a broadcast to them, opens the campaign's
  form with their name, the postcode that places them and the latest first
  line of their address given with that postcode, to save typing them again.
  The link carries only its copy's token: the three are put after the `#` of
  the page it leads to, which browsers send nowhere.

**Condition:** Article 9(2)(d), as members and people in regular contact
(below); legitimate interests.

**Where:** `supporters`, `supporter_links`, `supporter_merges` (which
supporter IDs were merged into which); places from `postcode_places` and
`named_places`, which hold postcodes and towns alone, through the
`supporter_place` view; the first line through the `supporter_contact` view,
which keeps nothing of its own.

**Kept:** With the records it links.

### Notes on supporters and politicians

**What:** What staff write about one, who wrote it and when, and when it was
last edited.

**Why:** So staff who meet or talk to someone can tell the rest of the team,
and see it on their page.

**Condition:** Legitimate interests. Staff are asked to write only what the
person would be happy to read, and nothing special category (health, beliefs).

**Where:** `notes`.

**Kept:** A supporter's until they're erased, and moved with them when merged;
a politician's while they're here. Its writer can change or delete one for a
day, and an admin can delete anyone's within that day; the audit log says who
did, and on whom, not what it said.

### Saved filters

**What:** A staff list's search and filters under a name, who made it and
when, who last changed it and when. A search or Near filter, and the name it
starts with, can hold a supporter's name, email, phone number or postcode.

**Why:** So staff can go back to a list they use often, and share it.

**Condition:** Legitimate interests.

**Where:** `saved_filters`.

**Kept:** Until someone deletes it; a supporter's exact details come out when
they're erased.

### Opt-outs

**What:**

- An email address or number, what it stopped: a topic by a way, every bulk
  email ("No bulk emails") or all email ("Do not email");
- where it came from (the Luma calendar's emails, Luma no longer listing it as
  a contact, a CiviCRM list, an email's unsubscribe link, a mail app's
  Unsubscribe button, a spam complaint, a reply, the contact preferences page,
  CiviCRM's suppression check, WhatsApp (its setting, a reply asking to stop,
  or a text it refused as they'd stopped), or staff told some other way), the
  copy of a broadcast it came from, the staff member who recorded one and how
  it was given, and when;
- when it came back, if it did.

**Why:** To never email an address that asked us not to, and to tell Global's
CRM of our stops, so PauseAI's other mail honours them too.

**Condition:** Legal obligation (PECR, the right to object), and the joint
controller agreement with Stichting PauseAI.

**Where:** `opt_outs`.

**Kept:** Kept after erasure: it exists to honour the person's wish.

### Our opt-outs sent to CiviCRM

**What:** For each opt-out of the newsletter or volunteering by email, or of
every bulk email, and each lift of "No bulk emails" or box ticked for the
newsletter or volunteering by email on the contact preferences page: the
address, the contact ID of its UK chapter contact, what changed, when and
where the person did it, an opt-in's words, and what CiviCRM answered.

**Why:** So Global's CRM, and the mail PauseAI sends from it, honour what the
person told us.

**Condition:** The joint controller agreement with Stichting PauseAI, a
disclosure to a joint controller; legal obligation for an opt-out.

**Where:** `civicrm_updates`, sent hourly to CiviCRM's chapter contacts API
(`updateSubscriptions`).

**Kept:** Kept after erasure while waiting to be sent, as an opt-out is;
erasure deletes those CiviCRM has answered, and an opt-in of theirs.

### The contact preferences page

**What:**

- Links to it, each the hash of its token, the address or number it's for and
  when it stops working;
- each box ticked there, a yes to a topic by a way for the address or a number
  of its owner's, or "No bulk emails" lifted, with the words beside it and
  when, and whether CiviCRM refused a lift;
- when someone with "No bulk emails" who ticked a box on a form was emailed
  how to lift it.

**Why:** So anyone can see and change what we send them, and a yes they give
there is theirs, with its words.

**Condition:** Consent (a yes given there), and legal obligation for what they
stop.

**Where:** `preference_links`, `preference_choices`,
`form_entries.bulk_notice_at`.

**Kept:** A link until erasure, though it works for 7 days, or 30 for a
number's; erasure deletes their links and their yeses, and the send log's rows
of each link and notice emailed them.

### Email problems and blocks

**What:** An address, that an email to it bounced or was reported as spam, and
the provider's reason.

**Why:** To not send to it again.

**Condition:** Legal obligation and legitimate interests (deliverability).

**Where:** `email_problems`, `email_blocks`.

**Kept:** Kept after erasure, for the same reason.

### Staff

**What:** Pauseai.uk addresses, the name on each Google account they log in
with, sessions (with the User-Agent of the browser each began in, to say which
browser and system it is), accounts and the sections and parts of the site
each can open, when each account last logged in and was last seen, when each
first saw each page in the navigation, which broadcasts, mailings and
campaigns each watches and why, which of our events each owns and who gave it
to them, which sections and parts of the site each is notified about all of
and what's emailed to them for each, which notifications were emailed to each
and who ended one, who pasted each key to an outside service into the Keys
page, or set it up there, and when, and the audit log of what each staff
member did (including which supporters they downloaded, by the list's filters,
and whom they erased, by ID). Every pauseai.uk address that logs in gets an
account, volunteers' included, and access ends when their Google account does.

**Why:** To run the staff interface and to be able to show who saw what.

**Condition:** Legitimate interests.

**Where:** `staff_sessions`, `staff_accounts`, `staff_permissions`,
`staff_nav_seen`, `watchers`, `event_owners`, `deals_with`, `not_emailed`,
`notifications`, `notification_sends`, `organisation_keys`, `audit_log`. An
account is the same person's at March to Freeze AI, where what they can open
and their sessions are kept apart ("March to Freeze AI", below).

**Kept:** Sessions a day, or 30 days renewed on use when kept; the audit log a
month (`lib/jobs/log-retention.server.ts`), but a politician's history (edits,
statuses, their address blocked) while they're here. The log gives a supporter
by ID, not by name or address, but an opt-out staff recorded is logged with
its address or number, a blocked address or number unblocked may be a
supporter's and a download's filters may name one.

### Errors on the site

**What:** Nothing about a person on purpose, but an error's own words can hold
some by accident (an address, an ID): the latest happening of each error as it
was thrown, with its stack trace, and for one from a visitor's browser, the
page's path with its IDs taken out and the browser's name and version. No IP
address, no request's path, body or headers.

**Why:** To find and fix what goes wrong on the site.

**Condition:** Legitimate interests.

**Where:** `errors_seen`, which only admins see. The emails about them to the
admins hold an error's words with numbers, addresses and anything quoted taken
out, and for a browser's error none of its words.

**Kept:** The latest happening replaces the one before, and an error not seen
for a month is deleted (`lib/jobs/log-retention.server.ts`).

### Scheduled jobs' runs

**What:** When each ran, who started it (a staff member's address, or its
schedule), the job's own account of what it found, which for the read of Gmail
includes the sender and subject of each message in the letters inbox it
couldn't account for, and what went wrong along the way: each problem's code,
its details, which the code's types hold to IDs, counts, public names and the
staff mailbox it's about, and the words of the error behind it, which, as an
outside service's own, can hold something of a person by accident.

**Why:** To see that the jobs run, and find and fix what goes wrong in one.

**Condition:** Legitimate interests.

**Where:** `import_runs`, which staff see on each job's page. The email about
a run's problems to staff says the same.

**Kept:** A run older than a month is deleted, or than three months for a job
that runs monthly, and one of a job that runs hourly or more often after a
week if nothing went wrong in it (`lib/jobs/log-retention.server.ts`).

### Postcodes typed on the home page

**What:** The postcode someone types to find events near them.

**Why:** To show nearby events.

**Condition:** Legitimate interests.

**Where:** Nowhere: sent to postcodes.io, and the place it finds kept only in
the open page.

**Kept:** Not kept.

### Analytics and Google Ads

**What:** The pages visited, rough location, device and browser, by cookies
set only once someone accepts them in the cookie banner, and cleared when they
decline or change their mind with "Cookie settings" in the footer. The join
form embedded from pauseai.info sets Stichting PauseAI's own Analytics
cookies, which that setting doesn't reach.

**Why:** To see how the site is used, and how our Google Ads do.

**Condition:** Consent, given in the cookie banner and withdrawn with "Cookie
settings" in the footer. The join form's, Stichting PauseAI's own policy.

**Where:** Google Analytics and Google Ads, by Google Tag Manager, in
Stichting PauseAI's Google account, for us.

**Kept:** Per Google's and Stichting PauseAI's terms.

### Donations

**Why:** To take and record donations.

**Condition:** Contract and legal obligation.

**Where:** Stripe.

**Kept:** 6 years, per the privacy policy.

### The wall of thanks

**What:** The name a donor gave at checkout and the date they last gave (that
checkout, or a later monthly payment on a gift they set up there), shown on
`/donate` when they answered yes to "Are you happy to be named on our wall of
thanks?"; their email, to count them once.

**Why:** To thank donors in public.

**Condition:** Explicit consent, Article 9(2)(a): naming someone as a donor
reveals a political opinion (below).

**Where:** Read from Stripe's Checkout Sessions and Payment Intents, and held
only in the site's cache of the page, for an hour.

**Kept:** Until they answer no at a later checkout, or staff change their
answer to No in Stripe.

## Political opinions

Who registered for a PauseAI protest, or wrote to their MP under a PauseAI
campaign, reveals a political opinion, which is special category data. The
condition is Article 9(2)(d): processing by a not-for-profit body with a
political aim, in the course of its legitimate activities, relating to its
members, former members or persons who have regular contact with it, with
no disclosure outside the body without consent. It needs:

- no disclosure outside PauseAI UK without the person's consent. Stichting
  PauseAI's member database shares a member's details with PauseAI UK
  where the member ticked "share your details with PauseAI UK", or joined
  before the form asked (July 2026): Stichting PauseAI accept this, and
  their privacy policy says chapters receive members' details. From 30
  June to 4 October 2026 the join form ticked that box for everyone with
  its required privacy checkbox, so, as in their CRM, a signup from then
  counts only with "Keep me informed" or an offer to volunteer or lead.
  The same consent would be needed the other way. Stichting PauseAI is a
  separate controller, not our processor;
- security in proportion: staff accounts, each opening only the sections
  and parts of the staff site an admin ticked for it, each download of
  supporters in the audit log, erasure on request, and the backups'
  retention below;
- the privacy policy saying so.

Naming a donor on `/donate` is disclosure to everyone, so it needs more
than 9(2)(d): the donor's explicit consent, Article 9(2)(a). That consent
is their answer at checkout to "Are you happy to be named on our wall of
thanks?". Every donate link asks it, with no answer chosen in advance. Each
person's latest answer counts, and checkouts from before the question was
asked (4 June 2026) count as no.

## Who has said yes

Which yes covers which topic, by email, text or call, is in
`docs/concepts/consent.md`, "Whether we'd contact someone". Here is why a
yes counts where it didn't come from a box of ours, and why one kind of
message needs none.

### "Keep me informed"

The join form's box puts a member on the UK newsletter list in CiviCRM,
whose `newsletter` list the hourly pull reads. We don't go by the box.
Every member whose details PauseAI UK holds is a yes to PauseAI UK Updates,
as giving their details to the UK chapter is asking to hear from it, and
an unsubscribe from that list is a no. The box tells us little, as it meant
different things depending on when they joined:

- before February 2026 there was no box, and every sign-up joined the
  mailing list;
- February to June 2026 the box was on a Tally form and required, so a
  tick says nothing;
- from 30 June 2026: "Connect me with my local PauseAI chapter, and keep
  me updated on global campaigns.";
- from 21 August 2026: "Get global campaign updates, plus news and ways to
  help from your local chapter.", with critical alerts possibly sent
  anyway and unsubscribing from any list at any time;
- from 4 October 2026: "Global campaign updates, plus news and ways to
  help from {chapter}" for those who shared their details, else "Global
  campaign updates and ways to help."

Many who left it unticked offered to volunteer.

### An earlier letter, and the Luma calendar

Two other yeses don't come from a box. A letter to an MP written on
pauseai.info's earlier form before it had a consent box (23 September 2026) is
a yes to PauseAI UK Updates by email, as most came from Eko, whose members
expect emails about causes. And being on our Luma calendar is a yes to Luma's
own emails and, with the newsletter, to PauseAI UK Updates including Luma.

### Event messages

An event message needs no yes. It's an email or a text staff write to
everyone going to an event, about that event alone: where to meet, a
change of venue, a step of the event such as asking for the meeting with
their MP that a lobbying day is. The ICO puts a message that's
administrative, with nothing promoted in it, outside the direct marketing
rules, so it goes to those going whatever they've said yes or no to, on
the legitimate interest of running the event. It says why it came and
that cancelling on Luma stops it, and it's never sent to someone who has
cancelled or been declined. Anything that promotes, another event or a
campaign, is a broadcast under a list.

## Processors

| Processor            | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Where                       |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Netlify              | Hosts the site and its database; keeps database backups for 3 to 30 days by plan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | US, with the UK addendum    |
| Cloudflare           | Runs the nightly backup, and holds it in R2: each database dump for 90 days, and an archive of every message kept in Netlify Blobs for 30 days (`backup/README.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | US/EU                       |
| Luma                 | Runs the events calendar and registrations; the source of the Luma data; takes the name and email of those the march sign-up, the conference sign-up and a paper sign-ups import register for an event, and their postcode and the first line of their address where the event asks for them; tells us of unsubscribes; takes off its calendar's contacts, by their email, anyone who has stopped events by email, or every bulk email: on the contact preferences page, by telling staff, by marking an email of ours as spam, or with "No bulk emails" or "Do not email" in CiviCRM                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | US                          |
| Google (Gmail)       | Sends supporters' letters to MPs from the letters inbox, and relays the messages between them; sends mailings to politicians, and the broadcasts to supporters that go by Gmail, from the connected account each is from; holds those mailboxes, where replies and bounces arrive. From a staff member's, the site reads only the IDs and reply headers of new messages, and fetches whole only those in our letters' threads, bounces, and, while the account keeps them, those in threads with a politician. policy@ and the group's archive are shared mail, so each message there is read for a politician named in what it quotes; the rest of Joseph's mailbox is found by its headers alone, and its quotes read only once found, and a thread found is read whole, including what came before the message that counts. The site keeps reading Joseph's mailbox until he turns it off, keeping only threads with politicians and the group's mail; the same would go for his personal Gmail, if it's used. From the letters inbox, it reads every message, as all of it is ours | US/EU                       |
| Netlify Blobs        | Keeps each message kept from a letter's thread, a supporter's letter or PauseAI's, and each one-off email, whole, gzipped; part of Netlify, above                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | US, with the UK addendum    |
| Postmark             | Sends staff emails, links to the contact preferences page, and forwards replies to letters sent before the letters inbox; sends email broadcasts to supporters, on its broadcast stream, with each copy's name, address and words; tells us of deliveries, bounces and complaints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | US                          |
| Meta (WhatsApp)      | Sends texts to supporters and to people in the WhatsApp waiting room, and brings us their messages to our number, by its WhatsApp Cloud API. It's given each number and the words, and tells us whether each text was delivered and read, and when someone stops our texts. It holds our templates                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | See Meta's terms            |
| postcodes.io         | Turns a postcode into a constituency or a place, and a town's name into a place: what visitors type, supporters' postcodes and cities, and what staff search for; keeps nothing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | UK                          |
| Anthropic            | Judges, with Claude, whether each news article the nightly press survey finds is coverage of us: its headline and the passages that mention us, which name public figures in their public role; and what kind of news site each new one is, from its name and address. And whether each reply to the WhatsApp waiting room reads as a real person, with the postcode and email in it: the reply's words alone, without their number or name                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | US                          |
| Airtable             | Holds the policy team's base, which the site reads nothing from. The politicians' markers, salutations and notes, PauseAI's emails to them and the letters sent through the earlier form ("Web form emails") were each copied from it once                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | US                          |
| Cloudflare Turnstile | The anti-spam check on the letter form, on the conference's sign-up, on asking to join the WhatsApp community, on asking for a link to the contact preferences page, and on the March to Freeze AI's form, but for London's march                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | US                          |
| Stripe               | Takes donations; holds each donor's name, email, address and payment details, and their answer to the wall of thanks question                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | See Stripe's privacy policy |

Stichting PauseAI isn't a processor of ours. Its CiviCRM, Global's CRM, is
where the members come from and where our opt-outs go, under the joint
controller agreement ("What we hold").

## Erasure and access

A request arrives by email, to the address in the privacy policy, and says
who the person is by their email address. It's answered within a month.

Staff who can open Supporters find the supporter by email and
erase them from their page, giving the request's reference. The reference
goes in the audit log without the name or address. Erasing them does this
by itself:

- it deletes what each source holds here (`docs/concepts/supporters.md`,
  "Supporters"), and staff's notes on them;
- it takes their exact details, ignoring case, out of saved filters, and
  out of the search and Near filter of each broadcast that will send no
  more: one that has all gone, one staff stopped, and one that stopped
  itself whose end has passed. A misspelt or partial name there can't be
  caught;
- it deletes the supporter's proxy, letters, drafts, kept messages and
  their blobs, and moves their messages in the letters inbox to Trash,
  which Gmail empties after 30 days. So the letters inbox needs nothing by
  hand. Deleting the messages at once would need full access to the
  mailbox, which the site doesn't ask for. Mail to an erased proxy is then
  not understood, and staff are told of it;
- it deletes every one-off email with their address on it, or in what it
  quotes, and its blob;
- it clears the sender and subject of their mail to policy@ that matched
  no politician, leaving its Gmail ID;
- it blanks the address, name, place and merge values on each copy of a
  broadcast they were sent, and skips a copy still to go. What became of
  each copy keeps what happened and when, without the provider's own
  words, such as a bounce's reason, which can quote the address;
- it deletes their replies to broadcasts, our answers to them, and the
  messages kept of them, their links to the contact preferences page and
  the yeses they ticked there, and what we sent CiviCRM for them that it
  has answered. What it hasn't answered yet is opt-outs, which go to it
  still;
- it deletes their place in the WhatsApp waiting room, with its chat, and
  that a number of theirs isn't on WhatsApp. It keeps a hash of each number
  they gave (`whatsapp_erased`), so that a WhatsApp group's next upload
  doesn't add them again, and a hash of each email they gave
  (`email_erased`), so that a later bulk upload doesn't add them again.

Their opt-outs, and their address's problems and blocks, stay, as they
exist to stop us contacting them ("What we hold").

Then by hand:

- in Luma, remove the person from the calendar's contacts, and ask Luma
  about its guest lists of past events. Luma's API can take a contact off
  the calendar, which the site does for an opt-out, but for an erasure we
  keep that step a person's. It has nothing for a past event's guest
  list;
- in the policy team's Gmail inbox, delete the copy of each letter and
  reply, for letters sent before the letters inbox;
- for any one-off email, delete its copy in the mailbox it was read from;
- for a reply to a broadcast, delete it and our answers to it in the
  mailbox it came to (hello@'s inbox and Sent);
- in Airtable, delete any letter they sent through the earlier form ("Web
  form emails");
- for a member, or a UK chapter contact in CiviCRM, erasure deletes our
  copy of their contact and keeps its ID in `civicrm_erased`; tell
  Stichting PauseAI, who hold the member database and CiviCRM, if
  the person wants to leave PauseAI as a whole, not only PauseAI UK.
  Passing erasure requests between us and them isn't automated;
- for a donor on the wall of thanks, go to the Stripe Dashboard and change
  their answer to "Are you happy to be named on our wall of thanks?" to No
  on each of their payments. They're off `/donate` within the hour.
  Stripe's record of the donation stays, for the six years the financial
  records need.

These aren't erased with the supporter:

- a politician's replies are kept, even when they mention a constituent
  ("What we hold"). A supporter named in one asks us in writing, and a
  person decides whether to delete it from `letter_replies`, Netlify Blobs
  and the sender's Gmail;
- the audit log keeps the address or number of an opt-out that staff
  recorded for them, and an address of theirs that was blocked or
  unblocked. Each of those entries is deleted with the rest of the log, a
  month after it was made (`lib/jobs/log-retention.server.ts`);
- a broadcast that can still send keeps its search, which may hold their
  name, email, number or postcode: a draft, one scheduled or sending, and
  one that stopped itself and can be set going again. Without its search,
  it would go to everyone its other filters find;
- the subject of a thread of one-off emails stays while the thread holds
  someone else's message, and it may be words the supporter wrote;
- an event's place is Luma's, and the import copies it again every 5
  minutes. For an event whose location Luma shows only to those registered,
  that may be the home of a host who has been erased;
- the backups, Netlify's and ours, expire by themselves (30 and 90 days,
  and 30 for our archives of the kept messages), which is what the policy
  says. They're never restored except to recover from a loss, after which
  the erasure would be repeated.

Nothing is done for the errors kept (`errors_seen`), or for the jobs' runs
(`import_runs`). Neither is kept by person, so erasure can't find anyone
there, and both go by themselves. A problem's details name nobody
(`docs/code-rules.md`, "Errors"). Whatever an error's words held by
accident goes when the error next happens, or a month after it last did.
The sender and subject of each message in the letters inbox that the read
of Gmail couldn't account for go with its run, within a month, as does
whatever the words of a run's problem held by accident: within three
months for a job that runs monthly, whose runs are kept that long.

A request for a copy of someone's data is answered from the supporter's
page, which shows everything held about them, plus the audit log's entries
for their ID.

## March to Freeze AI

March to Freeze AI (marchtofreeze.ai) is a second organisation the site serves
(`lib/organisations.ts`). It works in the US, where it's fiscally sponsored
by Ban RSI. It's separate from Safe AI Alliance Ltd, the UK company that
runs PauseAI UK. Every row the site holds for it carries its own
organisation, and no query for one organisation reads another's rows
(`docs/database.md`, "Each organisation's rows"). Someone who signs
up with both is a supporter of each, separately.

Two things are kept for both organisations together. A staff member's account
(`staff_accounts`) is the same person's at each, with what they can open and
their sessions kept for each apart. And an error on a page that's no one
organisation's is kept as no organisation's, where the admins of each see it
(`errors_seen`). An error on March to Freeze AI's own pages is its own, and
its admins see it.

What the site holds for it:

#### Sign-ups for the March to Freeze AI

**What:** Name and email, a phone number in international format and a ZIP
code where each was given, whether they ticked the box to get texts, the
`utm_source` of the link they came by, when, and whether Luma took them for
the march's event. Its form is on its own site and on PauseAI UK's page for the
march, and a sign-up is kept the same way from either. It takes the same from someone in the US with no
march near them, to be told of one (`march-interest`), always with a ZIP code,
registered for no event. From someone in any other country it takes less
(`march-interest-city`): name and email, the city they picked from the list of
the world's cities, by its name and its GeoNames id. What the form takes for
London's march, or from someone in the UK, is PauseAI UK's ("What we hold"),
and none of it is kept here.

**Why:** To know how many to expect, to register them for the march's event on
Luma, to email them its Updates till they unsubscribe, as giving an email is
the yes to that in the US, and to text those who ticked the box, which is
their written consent to texts. For one with no march near them, to tell them
when one is set up. Someone outside the US and the UK signs up for its emails,
which the line by the form's button says, so signing up is their consent.
Nobody's details are passed to another group: when a march is set up near
someone, March to Freeze AI tells them itself.

**Where:** `form_entries` (`march-2027-02`, `march-interest`), `form_entry_luma`.

#### Paper sign-ups

**What:** As PauseAI UK's ("What we hold"), name and email, a phone number in
international format, and as given a ZIP code, a town and its state, the date
and place they were collected, and whether Luma took them for each of its
events an import of the forms is linked to. A CSV of the forms, which is not
kept, and whose other columns go nowhere.

**Why:** To run the event they signed up for, to know who signed up while
flyering, and to tell them about its campaigns, by email and, with a number,
by text. Signing the form is the yes to both, as its printed wording says.

**Where:** `form_entries` (`paper-signup`), `form_entry_luma`,
`signup_upload_entries`, `signup_uploads`.

#### Bulk uploads

**What:** The email of each person on a list staff import, such as its
supporters from pauseai.info, and as the file gives them a name, a ZIP code, a
town and its state; what staff say the list is, and the day it was imported,
which its entries are dated. A CSV of them, which is not kept, and whose other
columns, a phone number's among them, go nowhere.

**Why:** To tell them about its campaigns by email, which they agreed to hear
about where they signed up. An entry is kept as a yes to email alone, which
never beats an unsubscribe, however old. The hash of every email of a
supporter who was erased, so that a later bulk upload doesn't add them again.

**Where:** `form_entries` (`bulk-upload`), `signup_upload_entries`,
`signup_uploads`, `email_erased`.

#### Luma registrations, hosts and contacts

**What:** From its own calendar (`https://luma.com/marchtofreezeai`), as
PauseAI UK's are from PauseAI UK's ("What we hold"): name, email, which of its
events they registered for and with what status, which they host, a phone
number, their answers to an event's questions that ask for a postcode or the
first line of an address, `utm_source`, when they followed the calendar and
when Luma last listed them as a contact; and where each of its events is, as
Luma gives it.

**Why:** To show its staff its events, with who registered for each and who
hosts it, each linked to their supporter, and to register for the march's
event anyone its form couldn't.

**Where:** `luma_people`, `luma_guests`, `luma_event_hosts`, `luma_events`,
copied every 5 minutes from Luma, once an admin has pasted its Luma key into
its Keys page, where it's kept encrypted (`organisation_keys`).

#### Opt-outs

**What:** An email address that unsubscribed from its Luma calendar's emails,
or that Luma no longer lists as a contact, and what staff record on a
supporter's page when someone asks them to stop, with who recorded it and how
it was given.

**Why:** To honour it. Staff recording a stop of events by email, or of every
bulk email, takes the address off its Luma calendar.

**Where:** `opt_outs`.

#### Supporters

**What:**

- The link between a Luma user and a person's sign-ups with the same email or
  the same mobile number;
- when each was first seen;
- roughly where each is, a place and a state, from their ZIP code, else a town
  they gave or the city they picked on its form, else their newest event.

**Why:** So staff see each person once, and can find supporters near somewhere.

**Where:** `supporters`, `supporter_links`, `supporter_merges`, and the kept
list made from them; places from `postcode_places` and `named_places`, which
hold ZIP codes and towns alone.

#### Broadcasts to its supporters

**What:** By email alone: as PauseAI UK's ("What we hold"), the filter that
chose who, the subject and words, who wrote it, and whose name and address
it's from; for each recipient a copy with the address, name, place and merge
values, the topics it went under, the hash of its unsubscribe link's token,
its Message-ID, its status and why it was skipped, and what Postmark reported
(delivered, bounced, complained). Each copy's foot has its unsubscribe link
and March to Freeze AI's postal address, its fiscal sponsor's.

**Why:** To write to many of its supporters at once, those it may email, and
see what happened.

**Where:** `mailings`, `broadcast_messages`, `broadcast_message_events`,
`email_sends`, `email_blocks`.

#### Contact preferences

**What:** The links to its contact preferences page
(marchtofreeze.ai/contact-preferences) emailed to someone who asked, by their
hash, and each box someone ticks or unticks there, with the words beside it.

**Why:** So someone can see and change what March to Freeze AI sends them, and
to show what they said yes to.

**Where:** `preference_links`, `preference_choices`, `opt_outs`.

#### Its staff

**What:** What each account can open on its staff pages, when each last logged
in there and was last seen, their sessions there, when each first saw each
page in its navigation, which of its events each owns, what each is notified
about and was emailed, their saved filters, who pasted each key into its Keys
page or set it up there, their notes on a supporter, and the log of what each
did, with each download of its supporters and each erasure.

**Why:** As for PauseAI UK.

**Where:** `staff_permissions`, `staff_sessions`, `staff_nav_seen`,
`event_owners`, `deals_with`, `not_emailed`, `notifications`,
`notification_sends`, `email_sends`, `saved_filters`, `organisation_keys`,
`notes`, `audit_log`.

#### Its scheduled jobs' runs

**What:** As PauseAI UK's ("What we hold"), for the jobs that run for it,
which copy its Luma calendar, load the list of ZIP codes and tidy its logs.

**Why:** As for PauseAI UK.

**Where:** `import_runs`.

It holds nothing else of theirs: no letters, no texts, and nothing from
CiviCRM. The list of US ZIP codes its form checks one against comes
from GeoNames, and is about places, not people. So is the list of the
world's cities, which is kept in the repo: its `/cities` answers its
form with a country's cities that match the letters someone has typed,
and keeps nothing of who asked.

- **Its email broadcasts go by Postmark**, on its own Postmark server, from
  "March to Freeze AI" <hello@marchtofreeze.ai>, to those its yeses allow:
  anyone who gave it an email, till they unsubscribe. No text goes to them, as
  it has no text sender. Each copy's unsubscribe link and the link at its foot
  go to its contact preferences page at marchtofreeze.ai, which shows its
  Updates, and, for someone on its Luma calendar, Luma's own messages, which
  they can leave there. Its foot gives Ban RSI's postal address, as US law
  asks of a commercial email.
- **The march's form sends no confirmation of its own.** The site
  registers each sign-up for the march's event on Luma, and Luma emails
  them its confirmation (`addLumaGuest()` in
  `lib/server/outside-services/luma-guests.server.ts`). While no Luma key
  is pasted, nothing goes to Luma, and the Luma import registers them once
  one is.
- **Its staff pages are open** at its own address, with Supporters, Import
  sign-ups, Broadcasts, Blocked addresses, Events, Scheduled jobs, the Audit
  log, Errors, Sent emails, Staff accounts and Keys (`parts` in
  `lib/organisations.ts`). Anyone with a pauseai.uk Google account can log in
  there (`staffDomains`). A first login opens only the dashboard and Your
  account, and an admin of March to Freeze AI ticks what each person can open.
  Whoever can open Supporters sees its sign-ups, can download them, which the
  audit log records, and can erase a supporter.
- **Processors:** each is in "Processors", above, with where it is.
  - Netlify hosts the site and its database.
  - Cloudflare holds the nightly backup, and runs Turnstile, the form's
    anti-spam check.
  - Luma runs its calendar and events, and is the source of its Luma data.
    It takes the name and email of each person the march's form registers,
    and their ZIP code if the event asks a question for a postcode. It
    tells us who unsubscribed from the calendar's emails. It takes off the
    calendar's contacts, by their email, anyone staff record as having
    stopped events by email, or every bulk email.
  - Postmark, on March to Freeze AI's own server, sends its staff the site's
    emails to them, about its scheduled jobs and its events, from
    noreply@marchtofreeze.ai; sends its email broadcasts, with each copy's name,
    address and words, and the links to its contact preferences page; and
    tells us of deliveries, bounces and complaints.
  - GeoNames is sent nothing about anyone. Nothing of its supporters' goes
    to postcodes.io, as a ZIP code or a town is found in its own list.
- **Its privacy policy** is at marchtofreeze.ai/privacy, and its form
  links to it under every sign-up March to Freeze AI keeps, on PauseAI UK's
  page too.
- **Erasure:** a supporter of March to Freeze AI is erased from its Supporters
  as PauseAI UK's is from PauseAI UK's ("Erasure and access", above), and
  only from March to Freeze AI. Staff who can open its Supporters erase them
  from their page there, giving the request's reference. Their Luma ID is
  kept (`luma_erased`), so its Luma import never copies them back, and
  Luma's own copy is removed by hand, as PauseAI UK's is.
- **Retention:** as PauseAI UK's sign-ups, until the person asks to be
  erased. Its Luma data, its jobs' runs and its audit log are kept as long
  as PauseAI UK's are ("What we hold").

## Assessment

This is the impact assessment for the supporters data. The ICO recommends
one when in doubt.

- **What and why.** One staff view of each person who registered for our
  events, wrote to their MP or joined PauseAI in the UK: name, contact
  details, which events, which letters, how they joined. It's so that
  staff can see who is involved and tell people about events near them.
- **Necessity.** The site already held the letters, Luma held the
  registrations, and Stichting PauseAI's member database held the members
  who shared their details with us. The change is a copy of Luma's data
  and of those members, and a link between them. Without it, staff export
  guest lists and members by hand into spreadsheets, which is less secure
  and less erasable.
- **Risks.**
  - Disclosure of political opinions through a staff account. It's met by:
    - each staff account opening only the sections and parts of the staff
      site an admin ticked for it (`lib/staff-sections.ts`), and a new
      account only Press and Asks, so more staff see supporters' details
      only as an admin decides, one person at a time;
    - a supporter's name and words on their letter to their MP shown only
      on the Supporters pages: a politician's page and Correspondence say
      "Constituent wrote", and searching Correspondence by name doesn't
      find the supporter;
    - a storyboard check that a new account can open only the dashboard,
      Your account, Press and Asks, and that none of those holds a
      supporter's name or email;
    - login with a pauseai.uk Google account;
    - sessions of a day, or 30 days renewed on use;
    - the audit log of each download of supporters.
  - Keeping data longer than needed: met by erasure on request and
    the backups' expiry.
  - Mailing someone who opted out: met by `opt_outs` being kept after
    erasure, and checked just before each copy of a broadcast goes.
  - Mailing a member who unsubscribed after joining: met by the hourly
    pull of CiviCRM's lists and flags, which `contact_permissions` reads
    before anything is sent.
  - Inaccuracy: the data is Luma's and CiviCRM's own, refreshed every 5
    minutes from Luma and hourly from CiviCRM.
- **Rights.** Access and erasure are as above. A person objects by any of
  the ways an opt-out is recorded ("What we hold"), among them an email's
  unsubscribe link, a reply asking us to stop, the contact preferences
  page, and unsubscribing in Luma or from a CiviCRM list.
- **Conclusion.** The processing is necessary and proportionate for a
  political not-for-profit's contact with its supporters, with the
  measures above. It's reviewed when a source or a use is added.

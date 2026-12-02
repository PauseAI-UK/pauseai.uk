# Global's onboarding emails

## In short

When someone in the UK joins PauseAI and agrees to share their details
with us, Global's CRM, CiviCRM, sends them a welcome email and sends us
alerts about them. Today those land only in Joseph's inbox, and nobody
can tell whether they're going out. If a welcome fails, or the address
they're CC'd to stops working, we don't find out.

We'll point them at onboarding@pauseai.uk, read that mailbox as we read
staff mailboxes now, and record each email on the supporter's history.
Then the site can say who joined but was never welcomed. Joseph's
mailbox is read too, for the history before the switch and for the
emails that keep going to him afterwards.

The chapter contacts API can't tell us any of this. It gives a contact's
details, flags and lists, and nothing about the emails CiviCRM sent them.

## What Global sends

Facts from PauseAI/pauseai-civicrm (`CRM_PauseaiCore_SignupMail`), as of
December 2026. The UK chapter's "New-member notification email" in
CiviCRM, on its Chapter details tab, decides where they go.

- **The welcome.** One message to the new member, with the chapter's
  onboarding address on Cc and as Reply-To. It's from `info@pauseai.uk`
  (the chapter's sender), or `onboarding@mail.pauseai.info` if that's
  ever unset. Its subject is "Welcome to PauseAI UK <name>!".
- **Onboarder alerts**, to the onboarding address alone, from
  `onboarding@mail.pauseai.info`:
  - "New PauseAI member from <country>: <name>"
  - "<name> now wants to get involved", when a subscriber starts
    volunteering
  - "Lead in <country>: <name>"
- **Every one carries `X-PauseAI-Mail-Kind`**: `welcome`,
  `alert_new_member`, `alert_escalation` or `alert_lead`. Global
  promises never to rename these values, as its own alert-deletion job
  matches them. That header, not the subject or sender, is how we
  recognise them.
- **Who gets the welcome.** Only signups from Global's join forms since
  9 October 2026, when CiviCRM took over from Airtable's automations.
  Older members, and anyone staff added in Airtable, never get one.
- **An onboarder is fixed per member when they join.** Changing the
  chapter's address changes it only for later signups. Members who joined
  before the change keep Joseph as their onboarder, so their later
  emails (a "now wants to get involved" alert, a second welcome after
  changing their address) still go to joseph@pauseai.uk.
- **Delivery.** CiviCRM records a welcome as sent once Amazon SES accepts
  it. A bounce from the onboarder's copy is deliberately ignored, so a
  dead onboarding address keeps being CC'd with no warning. A copy
  arriving in our mailbox is the only proof we can get that the message
  really went.

## Reading the mailboxes

- **onboarding@pauseai.uk** must be a real mailbox the site can connect
  to, not a Google Group or an alias that forwards to people.
- **joseph@pauseai.uk**, Joseph's own Gmail, connected as a staff
  account's Gmail is now (`lib/email/gmail-accounts.server.ts`), with the
  `gmail.readonly` scope it already asks for.
- The five-minute read (`lib/jobs/gmail-reading.server.ts`) adds
  `X-PauseAI-Mail-Kind` to the headers it fetches. A message with one of
  the four values is kept as an onboarding email, in whichever connected
  mailbox it arrives.
- **Only from Global.** Anyone can write the header, so it counts only on
  a message from `info@pauseai.uk` or `@mail.pauseai.info`, with Gmail's
  own check of the sender passing (DKIM and SPF in
  `Authentication-Results`).
- **One email, two mailboxes.** If a message reaches both, for example a
  welcome during the switch, it's kept once, by its `Message-ID`.

## What's kept

A new table, `civicrm_onboarding_emails`, with one row for each email:

- kind (the header's value);
- the member's address: the welcome's `To`, or, for an alert, the
  address its facts block gives (see "Open questions");
- the mailbox it was read from, and when it arrived;
- its `Message-ID` and Gmail's message ID, so staff can find it in
  Gmail.

**Never the body or its links.** The welcome holds the member's own
verification link and an opt-out link that never expires and opens their
preference centre. Neither is stored, logged or shown. An alert's facts
are about the member, and they're CiviCRM's to keep. We take only the
address, to know whose it is.

## On the supporter's history

More arms of `supporter_activity_civicrm`, joining the new table to
`civicrm_contacts` by the address, lowercased and trimmed, as every
source matches:

- "Welcome email from PauseAI Global", with its date;
- "Onboarding alert: new member", "…now wants to get involved",
  "…Lead".

A row whose address matches no CiviCRM contact, such as a member who
left the chapter, stays in the table and shows nowhere. If staff need
those, it becomes a source of its own (`lib/supporters/sources.server.ts`)
instead.

## Who joined but was never welcomed

After each hourly CiviCRM import, a contact is owed a welcome if it:

- joined on or after the day onboarding@pauseai.uk took over (a
  setting, so earlier contacts aren't flagged for emails that went to
  Joseph);
- has a `joined_date` at least two hours ago, longer than CiviCRM's own
  retries take when all is well;
- isn't gone, and has no welcome row.

Each one, together, makes one notification for the Supporters part of
the site, open while any remain: "N people who joined since <date> have
no welcome email". It lists them, with links. It isn't proof of a
failure: a member whose first name is missing, or whose address is on
hold, gets no welcome on purpose. The list is where staff look first.

If no onboarding email at all has arrived for two days while CiviCRM
contacts keep joining, that's a notification of its own. That's what a
broken onboarding address, or a mailbox the site has lost access to,
looks like.

## History from Joseph's mailbox

The read follows a mailbox from when it's connected. For the history
before that, a one-off search of Joseph's mailbox, as "Old letters" was
read once from his mail (`docs/domain-concepts.md`):

- `from:info@pauseai.uk subject:"Welcome to PauseAI"` and
  `from:onboarding@mail.pauseai.info`, from 9 October 2026, each message
  checked by its header as the read checks it.
- Before 9 October, Airtable sent these emails, without the header. We
  leave them out unless we decide they matter. If they do, they need
  their own way to be recognised, and their own kind, as they don't say
  what they are.

Joseph's mailbox stays connected while emails for members who joined
before the switch are still reaching him. The alerts stop after a day.
A repeat welcome can come up to a week after someone joins, so a week
after the switch his mailbox holds nothing new. He can disconnect it
then.

## Data protection

Before anything is built, `docs/data-protection.md` says:

- **What we hold**: that Global emailed a member, which kind, and when.
  It's about our own members, so the purpose and legal basis are the
  ones we have for CiviCRM's contacts.
- **What we read**: two more mailboxes, read as staff mailboxes are,
  keeping only these rows and nothing of the email.
- **Erasure**: deletes the rows for the person's addresses, along with
  their CiviCRM contact.
- **The privacy policy**: no change, if it already says Global shares
  new members with us and that we keep a record of our contact with
  them. Check that it does.

## Steps

1. Set up onboarding@pauseai.uk as a mailbox, and work out how the site
   connects it (see "Open questions").
2. The table, the read, and the check that a message is really from
   Global. Tested against a captured welcome and alert, with their
   links taken out.
3. The history arms, and the gallery's examples of each.
4. Connect Joseph's mailbox, and run the one-off search.
5. Change the UK chapter's address in CiviCRM to onboarding@pauseai.uk,
   and set the day it took over.
6. The missing-welcome notification, once a day's welcomes have arrived
   at the new mailbox.

## Open questions

- **Connecting a shared mailbox.** Staff connect their own Gmail, kept
  on their account in `staff_accounts`. onboarding@pauseai.uk is nobody's
  account. It could be a staff account that only exists to hold the
  connection, or a connection of its own like the letters inbox
  (`LETTERS_INBOX`). Which is it?
- **The member's address in an alert.** The alerts are CiviCRM message
  templates. We need to confirm their facts block gives the member's
  email address, and how to read it without keeping anything else. If it
  doesn't, an alert can only be matched by name and date, and might not
  be worth keeping.
- **Airtable-era emails.** Do the welcomes from before 9 October matter
  enough to recognise them without the header?
- **Who the notification is for.** The Supporters part of the site, or
  whoever now does onboarding?

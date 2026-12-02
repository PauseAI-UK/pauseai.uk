# Global's welcome emails

## In short

When someone in the UK joins PauseAI and agrees to share their details
with us, Global's CRM, CiviCRM, emails them a welcome. Our onboarder is
CC'd. Nobody here can tell whether those welcomes are going out: if one
fails, or the CC'd address stops working, we don't find out.

The site will read the CC'd copies from a mailbox it's connected to,
record each one on the supporter's history, and tell staff who joined
but was never welcomed. It starts with Joseph's mailbox, which gets them
now, and moves to onboarding@pauseai.uk once that exists.

A copy arriving is a round trip: it proves the welcome really left
Global's mail service. We can build this ourselves, with no change to
CiviCRM.

## What Global sends

These facts come from PauseAI/pauseai-civicrm, as of December 2026.

- **One welcome to each new member**, "Welcome to PauseAI UK <name>!",
  from `info@pauseai.uk`. The chapter's onboarding address is on Cc and
  is the Reply-To. A member who changes their email address within a
  week of joining gets another welcome at the new one, also CC'd.
- **Only the welcome is CC'd.** Global's follow-up two weeks later is a
  bulk mailing with nobody on Cc. Global's alerts to the onboarder ("New
  PauseAI member…") come to the same address, but we don't need them:
  the chapter contacts API already tells us who joined. The site ignores
  them.
- **The header.** Every welcome from CiviCRM carries
  `X-PauseAI-Mail-Kind: welcome`. Global promises never to rename it.
- **One setting decides where the copies go**: the UK chapter's
  "New-member notification email", on its Chapter details tab in
  CiviCRM. Each member's onboarder is fixed when they join, so changing
  the setting changes it only for people who join after.
- **How it's changed over time.**
  - Before 9 October 2026, Airtable sent the welcome, CC'd to Joseph,
    without the header.
  - From 9 to 15 October, CiviCRM sent Joseph a separate copy instead,
    "[Copy] Welcome to PauseAI UK <name>!", with its links disabled.
  - Since 15 October, CiviCRM has CC'd him on the welcome itself.

In December 2026 Joseph's mailbox held about 1,550 CC'd welcomes: about
750 from CiviCRM and about 800 from Airtable.

## Which mailbox

**Joseph's first.** joseph@pauseai.uk gets the copies today, so it can
be read now, connected as any staff member's Gmail is
(`lib/email/gmail-accounts.server.ts`), with the read-only access that
already asks for.

**onboarding@pauseai.uk when it exists.** Once that mailbox is set up
and connected, we change the chapter's address in CiviCRM to it. Both
are read the same way, so nothing else changes. Joseph's stays connected
for a week after the switch, as repeat welcomes for people who joined
before it still go to him. Then he can disconnect it.

onboarding@pauseai.uk must be a real mailbox, not a Google Group or an
alias that forwards to people.

## Reading the copies

The five-minute read (`lib/jobs/gmail-reading.server.ts`) adds
`X-PauseAI-Mail-Kind` to the headers it fetches. A message counts as a
welcome when:

- the header says `welcome`;
- it's from `info@pauseai.uk` or `@mail.pauseai.info`, and Gmail's own
  check of the sender passed (DKIM and SPF in `Authentication-Results`),
  since anyone can write the header.

The member is the message's `To`. A welcome in both mailboxes is kept
once, by its `Message-ID`.

## What's kept

A table, `civicrm_welcomes`, with a row for each welcome: the member's
address, when it arrived, the mailbox, its `Message-ID` and Gmail's ID
for it, and whether it was CiviCRM's or Airtable's.

**Never the body or its links.** The welcome holds the member's own
verification link, and an opt-out link that never expires and opens
their preferences. Nothing of the body is stored, logged or shown.

## On the supporter's history

"Welcome email from PauseAI Global", with its date, as another arm of
`supporter_activity_civicrm`, matched to the contact by address,
lowercased and trimmed. A welcome whose address no CiviCRM contact has,
such as someone who has left the chapter, is kept but not shown.

## Who was never welcomed

After each hourly CiviCRM import, a contact is missing a welcome if it
joined at least two hours ago, after we started reading the mailbox it
would come to, and isn't gone, and no welcome to its address has been
read.

All of them together make one notification for Supporters, open while
any remain, listing who and linking to each. It's a reason to look, not
proof: Global deliberately doesn't welcome someone with no first name,
or whose address is blocked.

If no welcome arrives for two days while contacts keep joining, that's a
notification of its own. That's what a wrong address in CiviCRM, or a
mailbox the site can no longer read, looks like.

## The history

A one-off search of Joseph's mailbox, run once his is connected:

- `cc:joseph@pauseai.uk subject:"Welcome to PauseAI"` finds both
  CiviCRM's welcomes (checked by the header, as the read checks them)
  and Airtable's (no header, from Airtable's sender, which the search
  confirms before we trust it);
- `subject:"[Copy] Welcome to PauseAI"` finds the week of copies, whose
  member is named only in the subject. They're matched to a contact by
  name, and where that's unclear, left out.

Only this one-off search trusts sender and subject without the header,
as a person checks what it matched. The five-minute read never does.

## Data protection

Before anything is built, `docs/data-protection.md` says:

- **What we hold**: that Global welcomed a member, and when. It's about
  our own members, with the purpose and legal basis we have for CiviCRM's
  contacts.
- **What we read**: Joseph's mailbox and then onboarding@pauseai.uk,
  read as staff mailboxes are, keeping only these rows.
- **Erasure**: deletes the person's rows, with their CiviCRM contact.
- **The privacy policy**: no change, if it already says Global shares
  new members with us and we keep a record of our contact with them.
  Check that it does.

## Steps

1. Connect Joseph's mailbox, with his agreement.
2. The table and the read, tested against a captured welcome with its
   links taken out.
3. The history arm, with the gallery's examples.
4. The one-off search of Joseph's mailbox.
5. The missing-welcome notifications.
6. When onboarding@pauseai.uk exists: connect it, change the chapter's
   address in CiviCRM to it, and disconnect Joseph's a week later.

## The alternative: ask Global for it

CiviCRM records each welcome as an activity on the member, with whether
it was sent, failed or cancelled, and why. If the chapter contacts API
returned those, we'd see failures and their reasons for every UK member,
whoever their onboarder, without reading any mailbox. But Global would
have to build it, and "sent" there means only that its mail service took
the email, not that it arrived. It could still be added later, to say
why a welcome is missing.

## Open questions

- **Connecting a shared mailbox.** Staff connect their own Gmail, kept
  on their account. onboarding@pauseai.uk is nobody's account. Does it
  get a staff account just to hold the connection, or a connection of
  its own, like the letters inbox?
- **Is Joseph's Gmail already connected?** If it is, step 1 is done.
  The read already looks through each connected mailbox's headers, but
  this would be the first time it records something about supporters
  from his.
- **Who the notification is for**: Supporters, or whoever does
  onboarding now?

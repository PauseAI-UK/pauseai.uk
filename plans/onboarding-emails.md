# Global's welcome emails

## The problem

Global's CRM, CiviCRM, emails each new UK member a welcome, and CCs our
onboarder. Nobody here can tell whether those welcomes go out. If one
fails, we don't find out.

## The plan

The site reads the CC'd copies from a Gmail it's connected to, shows
each on the supporter's history, and tells staff who joined but wasn't
welcomed.

1. **Read Joseph's mailbox**, which gets the copies now, connected as
   any staff Gmail is. A welcome is a message with the header
   `X-PauseAI-Mail-Kind: welcome` that Gmail says really came from
   `info@pauseai.uk`. The member is its `To`.
2. **Keep one row for each**: the member's address, when it arrived,
   and its message IDs. Never the body, which holds the member's opt-out
   link.
3. **Show it on the supporter's history**: "Welcome email from PauseAI
   Global".
4. **Notify staff** when a CiviCRM contact joined over two hours ago
   and has no welcome, and when no welcome at all has arrived for two
   days. A missing welcome is a reason to look, not proof: Global
   doesn't welcome a blocked address.
5. **Bring in the history** with a one-off search of Joseph's mailbox,
   `cc:joseph@pauseai.uk subject:"Welcome to PauseAI"`: about 750
   welcomes from CiviCRM, and about 800 from Airtable, which sent them
   before October 2026, without the header.
6. **Move to onboarding@pauseai.uk** when that mailbox exists: connect
   it, and set it as the UK chapter's "New-member notification email" in
   CiviCRM. Joseph's stays connected a week longer, as repeat welcomes
   for people who joined before the change still go to him.

## Data protection

`docs/data-protection.md` gains: we hold that Global welcomed a member,
and when, read from these two mailboxes; erasure deletes it with their
CiviCRM contact. Check the privacy policy covers keeping a record of
our contact with members.

## The alternative

Ask Global to return each welcome's status through the chapter contacts
API. That would give failures with their reasons, and need no mailbox.
But Global must build it, and it wouldn't prove a welcome arrived.

## Open questions

- How does the site connect a shared mailbox like
  onboarding@pauseai.uk, which is no staff member's account?
- Is Joseph's Gmail already connected?
- Who gets the notification?

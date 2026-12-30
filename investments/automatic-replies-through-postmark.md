# Automatic replies through Postmark wait for staff

Size: S. Kind: small fix.

## Problem

A reply to a letter waits for staff unless it's automatic (`replyToCheck` in `lib/letters/copy-states.ts`). The check finds an `auto_reply` event whose `gmailMessageId` is the reply's. That only works for replies read from Gmail. A reply that came through Postmark, to a campaign's letter, has no Gmail ID (`letter_replies.gmail_message_id` is null), so it can never count as automatic.

Postmark's inbound webhook keeps only the replies its own check (`isAutoReply` in `lib/letters/inbound.server.ts`) doesn't call automatic. So the ones that get through are those an office sends without the usual headers or subject, and staff press Nothing to do on each. Reading the kept message again finds nothing more, as `messageContent` asks the same question (`isMachineReply`).

## Fix

First find what marks the ones that get through. `isAcknowledgement` (`lib/email-parsing/subjects.ts`) already knows more subjects, such as "Thank you for contacting…", and may be enough. If their subjects are only "Re:" and the letter's, nothing but their words says so, and this may not be worth doing.

Then mark each kept reply as automatic or not when it's kept, as a column on `letter_replies`, whichever way it came, and have `replyToCheck` read that column rather than match events on the Gmail ID. A migration adds the column, and a job fills it for the replies kept so far, as their subjects are in the kept messages, not the database.

## Hits

- 2026-12-01: campaign letters' replies to check list automatic acknowledgements that came through Postmark, which staff clear with Nothing to do

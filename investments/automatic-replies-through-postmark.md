# Automatic replies through Postmark wait for staff

Size: S. Kind: small fix.

## Problem

A reply to a letter waits for staff unless it's automatic (`replyToCheck` in `lib/letters/copy-states.ts`). The check finds an `auto_reply` event whose `gmailMessageId` is the reply's. That only works for replies read from Gmail. A reply that came through Postmark, to a campaign's letter, has no Gmail ID (`letter_replies.gmail_message_id` is null), so it can never count as automatic, even when its headers or subject say a machine sent it.

Postmark's inbound webhook keeps only the replies its own check (`isAutoReply` in `lib/letters/inbound.server.ts`) doesn't call automatic. So the ones that get through are those an office sends without the usual headers, and staff press Nothing to do on each.

## Fix

Mark each kept reply as automatic or not when it's kept, as a column on `letter_replies`, whichever way it came, and have `replyToCheck` read that column rather than match events on the Gmail ID. Reading a kept message already says whether a machine sent it (`messageContent` in `lib/letters/threads.server.ts`), so the check is there to reuse. A migration fills the column for the replies kept so far.

## Hits

- 2026-12-01: campaign letters' replies to check list automatic acknowledgements that came through Postmark, which staff clear with Nothing to do

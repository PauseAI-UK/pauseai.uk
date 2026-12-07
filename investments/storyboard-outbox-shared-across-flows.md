# A flow can read another flow's WhatsApp text from the shared outbox

Size: S. Kind: small fix.

## Problem

Every storyboard flow's WhatsApp texts land in one outbox, as its emails do, and flows run at once. `newestText()` (`tests/storyboard/whatsapp-steps.ts`) picks the newest text to a number, so two flows that text the same fixture number at the same moment can read each other's. Emails don't have this problem: each one in the outbox names the database of the flow that sent it, and `newestEmail()` (`tests/storyboard/outbox-steps.ts`) keeps to the flow's own.

## Fix

Do the same for texts. WhatsApp's fake gets the flow's database already (`scope`, from `outsideFetch`), so it can write it into the text's file (`textNote` in `lib/server/fixtures/whatsapp-outbox.ts`), and `newestText()` can keep to the texts whose database is `flowDatabaseName(test.info())`.

## Hits

None yet.

# A flow can read another flow's email from the shared outbox

Size: S. Kind: small fix.

## Problem

Every storyboard flow's emails land in one outbox (`OUTBOX_DIR`, read by `newestEmail()` in `tests/storyboard/outbox-steps.ts`), and flows run at once. A flow that picks the newest email by its subject alone, or by its subject and an address every flow shares, such as the admin's, can pick up another flow's email when both send the same kind at the same moment. Its checks then fail on an email it didn't cause.

"Jane's letter bounces" (`tests/storyboard/replies.spec.ts`) still does this: it takes the newest "An email to Bouncy McTestface MP bounced" sent to the admin, and "A letter bounces" and "Letters by count" (`tests/storyboard/letters.spec.ts`) send that email too. "A letter bounces" itself now picks the one sent to its own staff member, which no other flow emails.

## Fix

Make it hard to read another flow's email: give `newestEmail()` a required argument that only this flow's emails match, such as an address the flow made (`staffEmail()`) or an ID from its own database, and move every caller to it. For "Jane's letter bounces", have the bounce reach a staff member only that flow has, as "A letter bounces" does by watching the campaign.

## Hits

- 2026-12-02: "A letter bounces" failed once in CI on #577, which doesn't touch letters: it read another flow's alert, sent only to the admin, ~15 min

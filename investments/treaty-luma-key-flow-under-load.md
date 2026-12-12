# The flow of AI Treaty Now's Luma key sometimes registers no one under load

Size: S. Kind: small fix.

## Problem

`tests/storyboard/treaty-march.spec.ts`, "AI Treaty Now's Luma key, and a sign-up kept till it has one", ends by running the Luma import and expecting "1 sign-up registered on Luma at a second try". Once, in a gate whose storyboard ran 327 flows, it failed on both viewports: the run was Done with 8 requests, not 10, read one guest list with one guest, and registered no one. So Jane was already a guest of the march's event on the fake Luma before the import's retry of kept sign-ups (`retryRegistrations` in `lib/events/luma-import.server.ts`), which leaves out anyone the event's guests already have. Run alone, and 12 times over (`npm run test:storyboard -- treaty-march -g "Luma key" --repeat-each 12`), it passes, and it passed in a full review before and after.

The form tries Luma before it answers (`app/(sites)/ai-treaty-now/register/route.ts`), with no key yet, so it isn't the form racing the key. What added her is still to find.

## Fix

Catch it: keep the flow's fake Luma state (`LUMA_DIR`, `lib/server/fixtures/flow-luma.ts`) and each request it answers, with the flow's database name, when the flow fails, and look at which request added Jane, and when. Then make the flow wait for what it depends on.

## Hits

- 2026-12-12: failed on both viewports in a gate on `organisations-phase-4`, load about 8 on 14 cores; passed alone, repeated, and in the next review, ~30 min

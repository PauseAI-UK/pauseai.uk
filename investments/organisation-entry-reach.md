# What lib/organisations.ts imports reaches every flow

Size: S. Kind: tools.

## Problem

Every flow runs `lib/organisations.ts`, through the proxy and `tests/storyboard/fixtures.ts`. A change inside one organisation's entry reaches only the flows that made a request as that organisation (`docs/storyboard.md`, "Which flows a review runs"), but a change to a file it imports still reaches every flow:

- `lib/content/pauseai-uk/place-words.ts`, PauseAI UK's words for each place its events are tagged with, which only the Luma import's tagging and the local groups' page read. Without the import it would reach about 240 of 500 sampled flows.
- `lib/staff-sections.ts`, the staff pages' tree, which it imports for the parts' names. Without the import it would reach about 368.

`tests/storyboard/fixtures.ts`, which every spec imports, also imports `lib/server/fixtures/flow-luma.ts`, `letters-inbox.ts` and `inbox-clock.ts`, though `docs/storyboard.md` says it imports nothing of the site but small constants.

## Fix

Count a change to a file that only one organisation's entry reads, such as `place-words.ts`, as a change to that entry. Take `staff-sections.ts`'s parts as types alone in `lib/organisations.ts`, if the check of an entry's parts can live elsewhere. Move what `fixtures.ts` needs of the fixtures' Luma and inbox into the specs that use them.

## Hits

- Week of 2026-12-10 (x3): `staff-sections.ts` changed in two PRs and `place-words.ts` in one, each reaching every flow

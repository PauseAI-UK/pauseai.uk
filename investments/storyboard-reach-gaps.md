# Where the storyboard's reach map is wrong

Size: M. Kind: tools.

## Problem

`scripts/storyboard-reach.mjs` works out which flows a change can reach. For two kinds of file it reaches too much, so a small change pictures every flow:

- **A redirect.** The proxy answers PauseAI UK's redirects (`lib/redirects.ts`, `lib/content/pauseai-uk/redirect-addresses.ts`) and runs for every page, so one changed address reaches every flow.
- **A service's fake.** Each outside service has one (`lib/server/fixtures/fakes/`), which its binding imports, so a new path that one page asks for reaches every flow that uses the service: about 310 of 507 for Luma's. Splitting the fake doesn't help, as the binding still imports every part.

## Fix

Ask first whether the code can be laid out so that it doesn't. A special case in the map that compared the text of the organisations' entries was tried and closed (#738) for working round the architecture, and reading which redirects or which of a fake's paths changed would be the same kind of thing.

## Hits

- 2026-12-22: moving London's march page to a new address made the review plan every flow, 1,012 runs, for one changed address and one new redirect
- 2026-12-17: answering Luma's webhook list in its fake, for the Keys page alone, planned a review of 306 flows rather than the Keys page's few
- 2026-12-18: making a webhook in Luma's fake, kept in the flow's part of the calendar (`lib/server/fixtures/flow-luma.ts`), for the Keys page alone, planned a review of every flow

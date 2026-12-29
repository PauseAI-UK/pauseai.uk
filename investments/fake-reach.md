# A new path in a service's fake reaches every flow that uses the service

Size: M. Kind: tools.

## Problem

Each outside service has one fake (`lib/server/fixtures/fakes/`), which its binding imports, and every page that asks the service imports the binding. So `scripts/storyboard-reach.mjs` counts a change anywhere in the fake as reaching every flow that uses the service, even a new path that only one page asks for. Splitting the fake doesn't help, as the binding still imports every part.

## Fix

Have the reach work out which paths a fake's change answers, and count it as reaching only the flows whose pages import the binding's functions that ask those paths. A change to the fake's shared code, outside one path's branch, still reaches every flow that uses the service.

## Hits

- 2026-12-17: answering Luma's webhook list in its fake, for the Keys page alone, planned a review of 306 flows rather than the Keys page's few
- 2026-12-18: making a webhook in Luma's fake, kept in the flow's part of the calendar (`lib/server/fixtures/flow-luma.ts`), for the Keys page alone, planned a review of every flow

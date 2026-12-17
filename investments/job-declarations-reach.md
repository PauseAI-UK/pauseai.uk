# A change to one job's declaration reaches hundreds of flows

Size: S. Kind: tools.

## Problem

`lib/import-runs.ts` holds every scheduled job's declaration (`JOBS`): its schedule, its keys, the places its description links to, and the helpers that read them. Many files import it for one helper, such as `importPath()` or a job's name, so `npm run reach` counts it as reaching about 350 of 500 sampled flows. A change to one job's `links`, which only its own Scheduled jobs page shows, plans a review of most of the suite.

## Fix

Move what only the Scheduled jobs pages read, such as each job's `links`, out of `lib/import-runs.ts` into a module those pages alone import, so a change to it reaches their flows and no others. Then check with `npm run reach` which other fields are read widely, and split those that aren't.

## Hits

- 2026-12-17: taking Mailings out of the tidying job's `links` planned 691 of 992 flows for a one-line change to its description

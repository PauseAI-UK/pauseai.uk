# A change to a redirect reaches every flow

Size: S. Kind: tools.

## Problem

The proxy answers PauseAI UK's redirects (`lib/redirects.ts`), and it runs for every page, so `scripts/storyboard-reach.mjs` counts any change to the list, or to the addresses it reads (`lib/content/pauseai-uk/redirect-addresses.ts`), as reaching every flow. A review then pictures the whole storyboard for a change that only moves one address.

## Fix

Have the reach check read which redirects a change adds, removes or alters, and count only the flows that visit those sources or destinations, plus the redirects section.

## Hits

- 2026-12-22: moving London's march page to a new address made the review plan every flow, 1,012 runs, for one changed address and one new redirect

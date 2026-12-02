# The biggest gallery flows time out in a large review

Size: S. Kind: small fixes.

## Problem

A gallery flow's time limit is 60 seconds plus 3 for each example on its page (`tests/storyboard/gallery.spec.ts`). Alone, on desktop, a frame of staff-kit (73 examples) takes about 1.3 seconds: half a second waiting for the page to be at rest, which every frame does, a third of a second for the screenshot, and the rest small steps. A review of hundreds of flows more than doubles each frame, so the biggest groups can still pass their limit, failing with no check wrong, and their frames show as gone.

The screenshot is the part that still grows with the page: it's a full-page screenshot clipped to the example, as the example is pictured with the page at the top, and Chromium lays out the whole page to take it.

## Fix

Picture the example without a full-page screenshot, such as by moving it to the top of the window for the picture, if that leaves its pixels as they are (`npm run storyboard:determinism` checks). Or split the biggest groups (staff-kit, staff-broadcasts, staff-mailings-events) into pages of their own. Raising the limit hides it.

## Hits

- 2026-11-30: staff-broadcasts and staff-mailings-events timed out at about 3.3 minutes in a review of 546 flows, and passed when rerun alone, ~10 min
- 2026-12-01: staff-kit (desktop) timed out in the gate's determinism check, run beside a review of 838 flows, and passed in its second run, failing the gate with no frame different, ~5 min

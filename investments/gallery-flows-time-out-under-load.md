# The biggest gallery flows time out in a large review

Size: S. Kind: small fixes.

## Problem

A gallery flow's time limit is 60 seconds plus 3 for each example on its page (`tests/storyboard/gallery.spec.ts`). A frame's cost grows with the page, as `frame()` does work over the whole page for each one: it waits for the page to be at rest twice, reads every element's background image, checks the dates and icons, and takes a full-page screenshot clipped to the example. Alone, on desktop, ui (23 examples) took 1.2 seconds a frame, staff-broadcasts (46) 1.7 and staff-kit (73) 2.1. So the biggest groups are well inside their limit alone, but a review of hundreds of flows more than doubles each frame, and they pass it, failing with no check wrong, and their frames show as gone.

## Fix

Make a frame of one example cost the same whatever page it's on: the background images and the screenshot of just the example, rather than of the whole page. Or split the biggest groups (staff-kit, staff-broadcasts, staff-mailings-events) into pages of their own. Raising the limit hides it.

## Hits

- 2026-11-30: staff-broadcasts and staff-mailings-events timed out at about 3.3 minutes in a review of 546 flows, and passed when rerun alone, ~10 min
- 2026-12-01: staff-kit (desktop) timed out in the gate's determinism check, run beside a review of 838 flows, and passed in its second run, failing the gate with no frame different, ~5 min

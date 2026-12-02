# The biggest gallery flows time out in a large review

Size: S. Kind: small fixes.

## Problem

A gallery flow's time limit is 60 seconds plus 3 for each example on its page (`tests/storyboard/gallery.spec.ts`). Alone, on desktop, a frame of staff-kit (73 examples) takes about 1.3 seconds: half a second waiting for the page to be at rest, which every frame does, and about 0.45 for the screenshot. A review of hundreds of flows more than doubles each frame, so the biggest groups may still pass their limit, failing with no check wrong, and their frames show as gone. Both hits came before a frame cost 1.3 seconds, so this may already be fixed: see whether it's hit again.

The screenshot is the part that grows with the page. It's a full-page screenshot clipped to the example, so Chromium lays out the whole page to take it: 85ms on ui's page (13,600px tall), 445ms on staff-kit's (88,800px). Tried and not worth it:

- Without `fullPage`, Playwright refuses a clip outside the window.
- Scrolling the example into the window needs another wait for the page to be at rest, as a scroll can set it moving, which costs about what it saves.
- Chromium's own screenshot of just the example's area (`Page.captureScreenshot` with `captureBeyondViewport`) skips Playwright's freezing of animations, so frames could differ between runs.

## Fix

If it's hit again, split the biggest groups (staff-kit, staff-broadcasts, staff-mailings-events) into pages of their own, so each page is shorter. Raising the limit hides it.

## Hits

- 2026-11-30: staff-broadcasts and staff-mailings-events timed out at about 3.3 minutes in a review of 546 flows, and passed when rerun alone, ~10 min
- 2026-12-01: staff-kit (desktop) timed out in the gate's determinism check, run beside a review of 838 flows, and passed in its second run, failing the gate with no frame different, ~5 min

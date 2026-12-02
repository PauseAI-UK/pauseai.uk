# A link far down the home page lands in the wrong place under load

Size: S. Kind: small fix.

## Problem

"A link far down the home page" (`tests/storyboard/scroll.spec.ts`), on a
phone, opens `/#join` and checks the browser's own jump puts `#join` just
below the sticky nav. Under load it fails in two ways:

- The page never jumps: `#join` stays about 6,800px down. `gotoSettled`'s
  comment says Chromium at phone size sometimes skips the jump while the
  page loads, and waiting for `load` made that rare, not impossible.
- The page jumps, then `#join` ends 64px from the top, under the 77px nav,
  about 26px higher than its scroll padding puts it. So something above it
  gets shorter after the jump. What that is isn't known yet. If it's the
  page, a visitor on a slow phone sees the same.

It passed 40 runs of 40 on a quiet machine, and failed 6 of 100 with the
processor kept busy (8 busy loops, 14 workers, `--repeat-each 100`, with
`STORYBOARD_SHOTS=1` so the phone project runs it).

## Fix

Under that load, record the height of each section of `main` just after
the jump and again once the page is at rest, to find what shrinks. If it's
the page, keep that section's height from changing after load, as the
people page's stand-in font does. If it's the flow's measure, fix that.
Then see whether the skipped jump still happens.

## Hits

- 2026-12-02: failed in a full storyboard review on a branch that doesn't reach it (`#join` never jumped to); reproduced the 64px case 6 times in 100 under load, ~25 min

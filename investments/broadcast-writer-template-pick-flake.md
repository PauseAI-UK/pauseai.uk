# The broadcast writer's template tests miss their press

Size: S. Kind: small fix.

## Problem

In `app/(staff)/staff/_components/broadcasts/BroadcastWriter.browser.test.tsx`, "deletes a template nothing else has, quietly, letting this draft's choice go first" can time out in CI on its second `pick()`. Playwright's log shows the template list moving under the press: another template took it, then the preview card beside the list did, which closed the list, and the choice was never visible again. It passed eight times out of eight run alone, with a storyboard running beside it.

"says why a template wasn't deleted", in the same file, timed out the same way on Delete it, its confirming press after Delete template: the page under the button moved, `<html>` took the press, which, outside the button, put Delete template back, and Confirm? was gone. It passed 40 times out of 40 alone, and 40 out of 40 with every core kept busy.

## Fix

Press in `pick()` (both copies in the file), and on Delete it, without a pointer press that the page's movement can redirect: wait for the button to be visible, focus it and press Enter. Or find what still moves the page after the step before shows, and wait for that.

## Hits

- 2026-11-26: failed Test (1 of 3) on a PR that didn't touch broadcasts, ~20 min
- 2026-12-01: "says why a template wasn't deleted" timed out on Delete it in the gate of #551, a PR that only changes the storyboard; couldn't reproduce in 80 runs, ~15 min

# The link flow's "where it goes" button can vanish before it's pressed

Size: S. Kind: small fix.

## Problem

The storyboard flow "A link, and a part made for everyone" (`tests/storyboard/mailings.spec.ts`) puts the cursor in a link, checks that the button saying where the link goes is visible, waits for the save, takes a frame, then presses the button. Now and then, on a busy machine, the button is gone by the time of the press, and the press waits out the test's minute. The cause isn't known yet. A likely one is the save landing while the cursor is in the link, so the editor draws again and the cursor leaves it.

## Fix

Reproduce it with the flow run many times at once on a loaded machine. If the save is the cause, wait for it before putting the cursor in the link, so nothing redraws the editor between the check and the press.

## Hits

- 2026-12-02: failed in main's run of a review, passed in the branch's; 30 runs at once after passed too, ~15 min

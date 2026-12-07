# The Watching bubble on a phone is open in one run and shut in another

Size: S. Kind: small fix.

## Problem

Flows that press Watch take a frame straight after, once the button says "Watching (1)". On a phone, the bubble listing who's watching is sometimes still open in that frame and sometimes shut, so the frame differs from main's on a branch that doesn't touch it: "A letter bounces" (letters) and "A reply to a text left waiting" (broadcasts). The cause isn't known. A likely one is the refresh after the press drawing the button again, which can close its bubble, landing before the frame in one run and after it in the other.

## Fix

Reproduce it with the two flows run many times at once on a loaded machine. Then decide whether the bubble stays open after a press, make it do so whatever the timing, and have the flows wait for that state before the frame.

## Hits

- 2026-12-07: a full review on a loaded machine (load 42 on 14 cores) showed both frames as changed on a branch that doesn't touch watching; opened both to rule them out, ~10 min

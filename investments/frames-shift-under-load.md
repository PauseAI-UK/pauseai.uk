# A frame lands somewhere else under load

Size: S. Kind: small fix.

## Problem

Under a heavy load, a storyboard frame showed the page scrolled to a different place from main's, though it matched main's in runs alone: the phone frame of Event owners landed 13px off main's scroll in a gate whose load reached several times the machine's cores. So the review showed a change the branch didn't make.

It hasn't been seen since. On 2 December, Event owners (phone) ran alone and then three times beside 28 processes keeping the CPU busy on 14 cores (`node -e` busy loops), and every frame was the same each time. #557 and #558, which changed how a frame waits for the page to be still, merged the day of the hit, so they may have fixed it.

## Fix

If it's hit again, note which frame and how far off, then reproduce it the same way, with more load or more runs, and find what the frame's scroll depends on that a slow machine changes. If it isn't hit by the end of December, delete this file.

## Hits

- 2026-12-01: under a gate's load, a phone frame of Event owners landed 13px off main's scroll, and matched main in two runs alone, ~5 min

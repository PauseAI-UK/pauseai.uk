# A frame lands somewhere else under load

Size: S. Kind: small fix.

## Problem

Under a heavy load, a storyboard frame can show the page scrolled to a different place from main's, though it matches main's in runs alone: the phone frame of Event owners landed 13px off main's scroll in a gate whose load reached several times the machine's cores. So the review shows a change the branch didn't make.

## Fix

Find what the frame's scroll depends on that a slow machine changes, such as a font, picture or layout that settles after `frame()` decides the page is at rest, and have `frame()` wait for it. Reproduce it first by running the flow beside a load (`stress`, or several flows at once).

## Hits

- 2026-12-01: under a gate's load, a phone frame of Event owners landed 13px off main's scroll, and matched main in two runs alone, ~5 min

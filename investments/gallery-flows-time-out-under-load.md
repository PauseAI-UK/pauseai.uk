# The biggest gallery flows time out in a large review

Size: S. Kind: small fixes.

## Problem

A gallery flow's time limit is 60 seconds plus 3 for each example on its page (`tests/storyboard/gallery.spec.ts`). The biggest groups, staff-broadcasts and staff-mailings-events, take most of that even alone: the two of them, on both viewports, ran in 2.8 minutes by themselves. In a review of hundreds of flows, the machine is busy and they pass the limit, failing with no check wrong, and their frames show as gone.

## Fix

Split the biggest groups into pages of their own, so no gallery flow is near its limit, or find what makes a frame of them slow and fix that. Raising the limit hides it.

## Hits

- 2026-11-30: both timed out at about 3.3 minutes in a review of 546 flows, and passed when rerun alone, ~10 min

# The gallery opens several bubbles at once

Size: S. Kind: small fix.

## Problem

The staff-politicians gallery group's frame of PoliticianDetails ("Their
aliases open at the foot") shows the "+7 more" bubble open in one run and
closed in another, on the same code. More than one example in the group opens
an `AddressesBubble` as the page loads (`open`), each for the same example
politician, so each with the id `addresses-7`: PoliticianDetails' and
PoliticianWriting's `AddressesBubbleExample`. Each is an auto popover, and
showing one closes any other open, so whichever opens last stays open. That
order isn't fixed, so a frame of an earlier example may catch its bubble
closed. Not yet proven: a frame of each order would show it.

## Fix

Open each example's bubble when its frame is taken, not as the whole group
loads: the frame's `?only=` leaves one example on the page, which can open its
own. Or give each example politician its own id, and open only one bubble per
group. Then run the group a few times to see the frame hold.

## Hits

- 2026-12-02: the PoliticianDetails frame differed from main's (bubble closed) on a branch that changes no page, ~15 min

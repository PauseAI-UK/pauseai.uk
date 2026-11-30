# A frame taken after "scroll if needed" depends on where the page was

Size: S. Kind: small fix.

## Problem

Many flows call `scrollIntoViewIfNeeded()` on something and then take a frame of the window. When the thing is already on screen, that call does nothing, so the picture shows wherever the steps before it happened to leave the page. In `tests/storyboard/broadcasts.spec.ts`, "A conditional variant on an approved template" (phone), frames 1 and 2 came out a few hundred pixels higher up the page than main's in a review of 611 flows, with the same content. The same build matched main in three runs of the flow alone and two runs of the whole broadcasts section on the phone, so it isn't reproduced on demand.

`broadcasts.spec.ts` has the most of these calls, and eleven other spec files have some.

## Fix

Before a frame of the window, scroll to a fixed place, as some flows already do: `element.evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }))`. Give the storyboard one helper for it, use it in place of `scrollIntoViewIfNeeded()` before a frame, and have a check fail on the bare call there. Each frame it moves will differ from main's once.

## Hits

- 2026-11-30: "A conditional variant on an approved template" (phone), frames 1 and 2, in a review of a branch that changes nothing on that page; five reruns to show it was unsteady, ~20 min
- 2026-11-30: `mailings.spec.ts`, "A link, and a part made for everyone" (desktop), frames 3 to 5, in a review of a branch that changes nothing on that page: the same content, 436px further down than main's. These frames follow clicks alone, with no scroll before them at all, so the fix covers them only if every window frame scrolls to a fixed place first. The branch gave the same scroll in three runs, so main's one kept run may be the odd one: a kept frame of main's is never run again, which makes that hard to tell; ~25 min

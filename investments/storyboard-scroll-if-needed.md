# A frame taken after "scroll if needed" depends on where the page was

Size: S. Kind: small fix.

## Problem

Many flows call `scrollIntoViewIfNeeded()` on something and then take a frame of the window. When the thing is already on screen, that call does nothing, so the picture shows wherever the steps before it happened to leave the page. In `tests/storyboard/broadcasts.spec.ts`, "A conditional variant on an approved template" (phone), frames 1 and 2 came out a few hundred pixels higher up the page than main's in a review of 611 flows, with the same content. The same build matched main in three runs of the flow alone and two runs of the whole broadcasts section on the phone, so it isn't reproduced on demand.

It's the load of a full review that moves them. In `mailings.spec.ts`, "A link, and a part made for everyone", frames 3 to 5 follow a click on a choice in the "+ Only those who…" menu, which scrolls the page only when the choice is below the window. The same code has given both places in full reviews, as main and as a branch, and always the same one, to the byte, run alone.

`broadcasts.spec.ts` has the most of these calls, and eleven other spec files have some.

## Fix

Before a frame of the window, scroll to a fixed place, as some flows already do: `element.evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }))`. Give the storyboard one helper for it, use it in place of `scrollIntoViewIfNeeded()` before a frame, and have a check fail on the bare call there. Each frame it moves will differ from main's once.

## Hits

- 2026-11-30: "A conditional variant on an approved template" (phone), frames 1 and 2, in a review of a branch that changes nothing on that page; five reruns to show it was unsteady, ~20 min
- 2026-11-30: `mailings.spec.ts`, "A link, and a part made for everyone" (desktop), frames 3 to 5, in a review of a branch that changes nothing on that page: the same content, 436px further down than main's. These frames follow clicks alone, with no scroll before them at all, so the fix covers them only if every window frame scrolls to a fixed place first; ~25 min
- 2026-11-30: the same frames, desktop and phone, in #537's review, which changes nothing on that page, with main's side the one further up this time; five runs of the flow alone, main's and the branch's, all the same, ~20 min
- 2026-11-30: the same frames, desktop and phone, in #540's review, which changes nothing on that page, scrolled to a different place than main's
- 2026-11-30: `broadcasts.spec.ts`, "An email for those whose MP hasn't signed" (desktop), frame 1, scrolled to a different place than main's in a review of a branch that changes nothing on that page
- 2026-12-01: `mailings.spec.ts`, "A link, and a part made for everyone" (desktop), frames 3 to 5, in #544's review, which changes nothing on that page: further down than main's
- 2026-12-01: `mailings.spec.ts`, "A test copy for someone who's no longer a recipient" (phone), frame 1, the same content a little further down than main's, in #544's review
- 2026-12-01: "A link, and a part made for everyone" frames 3 to 5 (desktop and phone) and "A conditional variant on an approved template" frames 1 and 2 (phone), scrolled to a different place than main's in #545's review of 429 flows, which changes nothing on those pages
- 2026-12-01: `broadcasts.spec.ts`, "A conditional variant on an approved template" (phone) frames 1 and 2, "A text with two variants, written, approved and sent" (desktop) frames 1 and 2, and "A text with a variant for some" (desktop) frames 1 and 2, in #546's review, which changes nothing on those pages: the same content scrolled to a different place than main's
- 2026-12-01: `mailings.spec.ts`, "A link, and a part made for everyone", frames 3 to 5, in #547's review, which changes nothing on that page: desktop's further down than main's, then on a rerun desktop's the same and phone's moved instead, ~10 min
- 2026-12-01: `broadcasts.spec.ts`, "A text with a variant for some" (phone), frame 1, in #547's review, which changes nothing above that bubble: the same content 50px lower than main's, in two runs
- 2026-12-01: "A conditional variant on an approved template" (phone), frames 1 and 2, in #547's review, again

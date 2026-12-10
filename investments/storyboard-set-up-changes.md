# A change to the storyboard's set-up reruns no flow

Size: S. Kind: tools.

## Problem

`scripts/storyboard-reach.mjs` counts the set-up every flow stands on (`SET_UP`: the migrations, the fixture SQL, `scripts/fresh-database.mjs`, the storyboard's global set-up) as reaching no flow by itself, on the grounds that a break there breaks every flow alike and the spot checks see it. But a change there needn't break anything: it can change what flows show. A fixture that adds a row, or a migration that changes what a view returns, changes frames without failing any.

A review carries each flow's frames from the latest run when nothing changed since reaches it, so after such a change it carries the old frames and pictures nothing new. On a branch whose changes already reach every flow, the review runs none of them again, and its frames show the set-up as it was.

## Fix

When a `SET_UP` file has changed since the latest run's commit, don't carry that run's frames: rerun the flows the branch reaches, as a first review would. Keep `SET_UP` reaching nothing against main, so a dependency bump still runs only the spot checks.

## Hits

- 2026-12-10: a fixture change to `connectLettersInbox()` left 24 frames showing the old fixture after a review, which ran none of the 913 flows; found by looking at the frames, then rerun with `--full`, ~35 min

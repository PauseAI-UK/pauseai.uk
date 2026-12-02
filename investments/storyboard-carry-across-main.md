# A review carries frames built on an older main

Size: S. Kind: tools.

## Problem

A review reuses frames from the previous review for each flow that nothing changed since that review can reach. It counts only the branch's own changes: what main has merged since doesn't count (AGENTS.md, "The storyboard"). Main's frames, though, come from the main the branch now starts from. So when main changes a page after a branch's frame was taken, the review compares the old frame with main's new one. It shows the difference as a change the branch made, when the branch never touched that page.

The checkout's last review can be another branch's, built on an older main. `carryable()` in `scripts/storyboard-main.mjs` drops a flow only when the suite no longer has it, or its pictures are from `--this-suite-on-main`. It doesn't ask which code the frames were built from.

## Fix

Record, with each flow's frames, the commit they were built from. Before reusing a flow, check that nothing it reaches differs between that commit and HEAD, counting main's merges as well as the branch's own changes (`scripts/storyboard-reach.mjs` already maps files to flows). Rerun any flow that fails the check. Then correct the sentence in AGENTS.md ("The storyboard") that says what main merged doesn't count, as it applies to the flows a review pictures and not to the frames it reuses.

## Hits

- 2026-12-02: the home page's "Campaigns menu" frame showed the hero's old "superhuman artificial intelligence" as this branch's change. It was taken from a review built before #562 changed the line, ~15 min to trace

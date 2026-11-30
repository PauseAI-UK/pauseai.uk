# The fold arrow is drawn in two places

Size: S. Kind: small fix.

## Problem

A row that folds open, its arrow at its start turning down while it's open, is drawn twice: by `FoldRow` in the staff kit (`app/(staff)/staff/_components/ui/Rows.tsx` and its CSS), used by the waiting room, and by the job runs' own CSS (`app/(staff)/staff/_components/jobs/RunBox.module.css`, `summary.row::before`). They look the same, so a change to one leaves the other behind.

## Fix

Give the job runs' rows the kit's arrow: `FoldRow`, or a shared class for the arrow if their columns (time, how it ended, what it found) don't fit `FoldRow`'s.

## Hits

- 2026-11-30: wrote the waiting room's fold row with its own copy of the job runs' arrow, as moving the job runs over would have widened a small PR, ~15 min

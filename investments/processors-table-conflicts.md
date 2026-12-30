# The data protection doc's table of processors conflicts on every edit

Size: S. Kind: small fix.

## Problem

`docs/data-protection.md` lists the processors in a Markdown table, a row for each, every line over a thousand characters long. Prettier pads each cell to its column's width, so changing the longest cell's words rewrites every line, and two branches that each change a different row can conflict on the whole table. The rest of the doc is in sections, which don't.

## Fix

Make the table a list, an item for each processor, whose text wraps at the doc's width.

## Hits

- 2026-12-18: a rebase onto a main that had changed one other row of a table in this doc conflicted at four of its eleven commits, and taking the branch's side dropped main's change to a second table, ~25 min

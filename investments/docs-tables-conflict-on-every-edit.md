# The data protection doc's tables conflict on every edit

Size: S. Kind: small fix.

## Problem

`docs/data-protection.md` keeps what the site holds as Markdown tables, one row a kind of data, each row a single line of a thousand characters or more. Prettier pads every cell to its column's width, so changing one cell's words rewrites every line of the table. Two branches that each change a different row then conflict on the whole table, and Git shows the conflict as two copies of it that differ somewhere in lines too long to read.

A change that adds, copies or uses data about a person has to update this doc (`docs/code-rules.md`, "Naming and data"), so most feature branches touch it.

## Fix

Keep each kind of data as a short section, or a list item with "Why" and "Where" on lines of its own, in place of a table row. A change to one then touches a few lines of prose, which wrap at the doc's width, and merges with a change to another.

## Hits

- 2026-12-18: a rebase onto a main that had changed one other row of the same table conflicted at four of its eleven commits. Taking the branch's side at each dropped main's change to a second table, which a comparison of the two files with their spacing taken out found afterwards, ~25 min

# Why a file reaches a flow

Size: S. Kind: tools.

## Problem

`npm run reach` says how many flows a file reaches, but not why. To narrow a file's reach you need two more answers: which pages and routes a flow opened that lead to it, and the chain of imports from one of them to the file. Neither has a command, so each session writes its own scripts in `tmp/` on top of `scripts/storyboard-reach.mjs`, and loses them with its worktree.

## Fix

Add both to `scripts/reach.mjs`, with tests:

1. `npm run reach -- --doors <file>`: for the flows that reach the file, each page or route they opened that leads to it, with how many flows go through it, and how many flows reach the file only through the doors named.
2. `npm run reach -- --path <from> <to>`: the shortest chain of imports from one file to another.

## Hits

- 2026-12-01: wrote both as scripts in tmp/ to narrow the imports in #559, then wrote them again after its worktree was removed, ~20 min

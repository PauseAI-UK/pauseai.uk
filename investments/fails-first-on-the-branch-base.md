# Seeing a test fail on the code before a fix

Size: S. Kind: tools.

## Problem

AGENTS.md asks for a bug's test to fail on the code as it is before the fix. In the middle of a refactor, the fix is mixed into many uncommitted changes, so running the new test on the code as it was means stashing everything, putting the test file back, running it, and restoring the tree. Where the refactor renamed a module the test imports, the test file has to be rewritten for the old code too. Each agent writes this by hand, in a script in `tmp/`.

## Fix

A command, `npm run fails-first -- <test file> [-t pattern] [--base <ref>]`, that runs the working tree's version of a test file against `<ref>` (the branch's last push by default) in a scratch checkout, so the working tree is never stashed, and prints the result.

## Hits

- 2026-12-15: wrote tmp/senders-fails-first.sh to stash, run a test on the last push and restore, and rewrote a renamed import in the test for the old code; a checkpoint commit made one run compare against the fix, ~20 min

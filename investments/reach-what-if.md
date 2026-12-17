# Asking the reach map what a split would save

Size: S. Kind: tools.

## Problem

`npm run reach` says how many flows reach a file now, but not how many would if an import were gone. Before splitting a module to narrow a review, the only way to know whether the split is worth it is to write a script that rebuilds the reach map without some imports and counts again. Splits that look right often save nothing, as the same flows reach the file another way.

## Fix

Add `npm run reach -- --without <from>:<to> … <file>`, which counts the flows that reach `<file>` with those imports left out, beside the count now.

## Hits

- 2026-12-17 (x2): wrote scripts in tmp/ to count reach with imports cut, to weigh moving each feature's problems out of its copy file (it saved about 25 flows a feature, so wasn't done) and two other splits, ~30 min

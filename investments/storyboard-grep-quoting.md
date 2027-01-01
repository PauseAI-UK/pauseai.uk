# The storyboard's -g fails on some patterns, saying nothing

Size: S. Kind: tools.

## Problem

`npm run storyboard -- -g "^(WhatsApp's keys|Words too long for WhatsApp)$"` stops at once with "Couldn't list the flows" and an empty stderr (`scripts/storyboard.mjs`, `listFlows`). The same flows run with `-g "s keys$|too long for WhatsApp"`, so it's the pattern's apostrophe, brackets or `^`, passed on to Playwright's listing some way that breaks it. Nothing says which, or what went wrong.

## Fix

Pass `-g` to Playwright as one argument without a shell, or quote it, and print Playwright's stdout too when listing fails, so the reason shows.

## Hits

- 2026-12-31: a narrow rerun of two broadcasts flows failed with no reason, retried with a simpler pattern, ~5 min

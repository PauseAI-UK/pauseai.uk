# A browser test's lookup that finds nothing waits a minute

Size: S. Kind: small fix.

## Problem

In the browser project, a locator that matches nothing waits 60 seconds before its test fails, and each test in the file waits its own minute. A label that gains "(Optional)" is enough: `page.getByLabelText("ZIP code")` matches the whole name, so every test that fills the field in sits for a minute, and `npm run test:changed` runs for ten or more with nothing to say why. `toHaveTextContent("…")` matches the whole text too, and takes no pattern, which reads as a missing element when the text is there.

## Fix

Give the browser project's locators and `expect.element` a short limit, a few seconds, as nothing in a component test takes longer once it has rendered (`vitest.config.mts`, the browser project's `expect.poll` and locator timeouts). Say in `docs/testing.md` that a label or text is matched whole, with the pattern to use for part of one.

## Hits

- 2026-12-18: a field's label gained "(Optional)", and two files' tests waited a minute each before failing, ~15 min across three runs
- 2026-12-18: `toHaveTextContent` with part of an alert's words waited a minute twice before the failure said the words were there, ~5 min

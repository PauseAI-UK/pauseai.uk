# A browser test's chosen day passing

Size: S. Kind: small fix.

## Problem

`chooseDay()` in `tests/browser/date-picker.ts` opens the date picker, which starts at today, and clicks "Later weeks" until the day is in view. When a test asks for a fixed day that has since passed, the day never comes into view, so it clicks until the test times out, a minute later, with a click timeout that doesn't say why. A test written with a day a few weeks ahead passes until that day, then fails on every branch based on a main from before it was fixed, including Dependabot's.

## Fix

Have `chooseDay()` throw at once, saying the day is before the calendar's first, when the day is before today. Then look for the other callers that pass a fixed day without faking today, and give each a faked today or a day far ahead.

## Hits

- 2026-12-22: Dependabot's weekly PR failed on the ask form's test, which chose 9 December, ~5 min

# The gate's checks time out under its own load

Size: S. Kind: tools.

## Problem

`npm run gate` runs the storyboard review, `npm test` and the linters at once. On a 14-core machine with a branch served beside it (`npm run serve`), the load average reached 98: `npm run lint` hit its 5-minute limit after taking under a minute and a half in the runs before, and a browser test file (`BroadcastWriter.browser.test.tsx`) passed its own 5-minute limit, though it takes 68 seconds alone. The gate then fails on checks that pass, and the failures look like the code's.

## Fix

Have the gate measure the machine before it starts its groups, and run the storyboard after the tests and linters when the load is already high, or always on a machine below some number of cores. Say in its table when a check stopped at its limit while the load was high, so a timeout from load isn't read as a failure of the code.

## Hits

- 2026-11-30: lint and a browser test file timed out in a gate beside a served branch; reran them alone, which passed, ~20 min

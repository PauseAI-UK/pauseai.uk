# The gate's checks time out under its own load

Size: S. Kind: tools.

## Problem

`npm run gate` runs the storyboard review, `npm test` and the linters at once. On a 14-core machine with a branch served beside it (`npm run serve`), the load average reached 98: `npm run lint` hit its 5-minute limit after taking under a minute and a half in the runs before, and a browser test file (`BroadcastWriter.browser.test.tsx`) passed its own 5-minute limit, though it takes 68 seconds alone. The gate then fails on checks that pass, and the failures look like the code's. In the same gate, the storyboard's "A broadcast by email" timed out at 60 seconds, though it passes in about 20 alone.

## Fix

Have the gate measure the machine before it starts its groups, and run the storyboard after the tests and linters when the load is already high, or always on a machine below some number of cores. Its table already says when a check stopped at its limit with the load over the cores.

## Hits

- 2026-11-30: lint and a browser test file timed out in a gate beside a served branch; reran them alone, which passed, ~20 min
- 2026-11-30: "A broadcast by email" timed out at 60 seconds in a gate whose load average reached 98, and passed in 20 to 37 seconds alone, ~15 min
- 2026-12-01: two flows (a broadcast's two variants, a mailing's link and part) timed out at a minute in a gate's review of 583 flows, and passed alone in 13 and 34 seconds, ~5 min
- 2026-12-01: under the same gate's load, a phone frame of Event owners landed 13px off main's scroll, and matched main in two runs alone, ~5 min

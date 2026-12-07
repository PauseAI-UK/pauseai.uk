# The type check on TypeScript 7

Size: M. Kind: small fix.

## Problem

`npm run typecheck` runs TypeScript 6's compiler (`scripts/typecheck.mjs`), which takes about 15 seconds and 1.9 GB on every branch, in the gate and in CI. TypeScript 7, the Go port, checks the same code in about a second, and Oxlint can run it in the same pass as the lint (`oxlint --type-aware --type-check`), for about 4 seconds in all.

The type check stays on 6 for one check: a promise used where its value was meant, as in `Boolean(promise)` or `promise ?? fallback` (`promiseAsValue` there). It needs TypeScript's type checker from JavaScript, which TypeScript 7.0 doesn't offer, and Oxlint's JavaScript plugins don't get types yet. No built-in rule catches `Boolean(promise)`, the case that once let a text be scheduled with no number to send from.

`tests/checks/` and two scripts also use TypeScript 6's API, but only to parse code.

## Fix

Move `promiseAsValue` to where TypeScript 7's types can reach it, then type-check with `oxlint --type-aware --type-check` and drop `scripts/typecheck.mjs`:

- an Oxlint JavaScript plugin, once those get type information (oxc's PR #29250);
- or TypeScript 7.1's own API, which talks to the Go compiler as a separate process.

Keep TypeScript 6 for what only parses, beside 7 (`@typescript/typescript6`, as Microsoft's 7.0 announcement describes), until those move to a parser of their own. `LetterThread.tsx` needs one rename for TypeScript 7, whose rules for a type import named like a local function are stricter.

## Hits

None yet.

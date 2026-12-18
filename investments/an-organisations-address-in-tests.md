# An organisation's address is written into the tests and docs

Size: S. Kind: small fix.

## Problem

Safe AI Alliance US's address is in its entry in `lib/organisations.ts`, and written out again as a literal in about forty test files, the fixture build's list of hosts (`FIXTURE_HOSTS`), the fake Postmark's server names and the docs. Changing the address means the same edit in each, and a search has to find every way it's written: with `www`, in mixed case, with its dots escaped in a pattern, in a file's name, and as the first word of a made-up address.

## Fix

Tests take the address from the organisation's entry (`ALLIANCE_ORIGIN`, `ALLIANCE_HOSTS`, `hostsOf()`), as some do already, and a check fails on the literal anywhere but the entry and the docs. `FIXTURE_HOSTS` is a `.mjs` file that can't import the entry, and `lib/site-hosts.test.ts` checks it against it, which can stay.

## Hits

- 2026-12-18: the address changed, and it was 124 edits in 43 files, with three that a search for the plain address missed

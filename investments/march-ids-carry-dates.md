# A march's names in the code carry its date

Size: S. Kind: small fix.

## Problem

Some of a march's names in the code are the month it was first planned for. Marches move, and the names don't move with them:

- London's march is on 13 March 2027, but its key in `MARCHES` (`lib/marches.ts`) is `uk-2027-04`.
- Sign-ups for the March to Freeze AI are kept as `march-freeze`, but older ones are still under `march-2027-04` (PauseAI UK's) and `march-2027-02` (March to Freeze AI's). Both names have to stay in `FORMS` and in the database's `forms` until those sign-ups move.

Staff don't see the key, but whoever reads the code or the database is told the wrong date.

## Fix

1. Once `march-freeze` is live, a migration moves every entry under the two old names to it, and deletes their rows of `forms`. The same PR takes them out of `FORMS` and `docs/data-protection.md`. It has to wait for the deploy, as the code before it saves sign-ups under the old names.
2. Rename the key `uk-2027-04` to one without a date. It's only in the code, so it needs no migration.

## Hits

- 2026-12-22: London's march moved from 10 April to 13 March 2027. Its page moved to a new address, but its form kept `march-2027-04`, as renaming it mid-sign-up wasn't worth the risk to its consent rows, ~20 min weighing it up

# A march's names in the code carry its date

Size: S. Kind: small fix.

## Problem

London's march is on 13 March 2027, but its key in `MARCHES` (`lib/marches.ts`) is `uk-2027-04`, the month it was first planned for. Marches move, and a name with a date in it doesn't move with them. Staff don't see the key, but whoever reads the code is told the wrong date.

## Fix

Rename the key to one without a date. It's only in the code, so it needs no migration.

## Hits

- 2026-12-22: London's march moved from 10 April to 13 March 2027. Its page moved to a new address, but its form kept `march-2027-04`, as renaming it mid-sign-up wasn't worth the risk to its consent rows, ~20 min weighing it up

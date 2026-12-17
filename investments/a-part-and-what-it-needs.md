# A part given to an organisation without the parts it needs

Size: S. Kind: small fix.

## Problem

An organisation's entry in `lib/organisations.ts` lists its parts, and nothing says which other parts a part needs. Safe AI Alliance US was given Broadcasts without Blocked addresses, so its staff couldn't see or lift what its broadcasts blocked, and a supporter's page linked to a 404. It was found only once someone used it on the live site. Jobs come from what an organisation has (`runsFor` in `lib/import-runs.ts`), so a part can't lack the jobs it needs.

## Fix

Say beside each part the parts it links to. A check in `tests/checks/` then fails on an organisation that has a part without them, naming what's missing.

## Hits

- 2026-12-16: Safe AI Alliance US's first broadcast had no Blocked addresses for what its broadcasts block

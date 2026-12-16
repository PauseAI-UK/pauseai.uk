# A part given to an organisation without what it needs

Size: S. Kind: small fix.

## Problem

An organisation's entry in `lib/organisations.ts` lists its parts and its scheduled jobs apart, and nothing says which jobs or other parts a part needs. AI Treaty Now was given Broadcasts without the sending job (`send-mailings`), so its broadcasts never went, and without Blocked addresses, so its staff couldn't see or lift what its broadcasts blocked, and a supporter's page linked to a 404. Each was found only once someone used it on the live site.

## Fix

Say beside each part what it needs: the jobs that do its work, and the parts it links to. A check in `tests/checks/` then fails on an organisation that has a part without them, naming what's missing.

## Hits

- 2026-12-16: AI Treaty Now's first broadcast didn't go, as it had Broadcasts but not the sending job; and it had no Blocked addresses for what its broadcasts block

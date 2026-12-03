# An email's purpose, listed once

Size: S. Kind: small fixes.

## Problem

A new purpose for an email is written in seven places, and nothing says which until each check fails in turn: the `Purpose` type and the set of those that go whatever lists someone is on (`lib/email/email.server.ts`), its name for staff (`lib/email/copy.ts`), what kind of email it counts as among the blocked addresses (`lib/oversight/blocks.server.ts`), the sends erasing a supporter deletes (`lib/erasure/erase.server.ts`), the list the database's `CHECK` is compared with (`netlify/database/check-constraints.test.ts`), the `CHECK` itself in a migration, and the list in `docs/domain-concepts.md`, which had fallen a purpose behind.

## Fix

One table of purposes in `lib/email/`, each with its name for staff, whether it goes whatever lists someone is on, what kind it counts as, and whether it's about a supporter, so erasing one deletes it. The type, the set, the names, the blocks' kinds and erasure's list are made from it, and the test compares the table with the `CHECK`. The doc points at the table.

## Hits

- 2026-12-03: adding the purpose of a conference's emails, found the places one failing check at a time, ~15 min

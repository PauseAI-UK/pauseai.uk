# Row types from the schema

Size: M. Kind: architecture.

## Problem

Every query's result type is written by hand: about 900 `query<...>()` calls and over 300 `AS "camelCase"` aliases, tests included. Nothing ties them to the schema, so a changed column is found at runtime, or not at all. The rows tests insert are tied to it, by `tests/columns.generated.ts`, which `npm run db:schema` writes.

## Fix

Generate table and enum types from the template database with kanel (https://github.com/kristiandupont/kanel), or type each query from its SQL with pgtyped (https://pgtyped.dev). Status unions then come from the CHECK constraints. That replaces the test that compares each CHECK's list with its TypeScript constant (`netlify/database/check-constraints.test.ts`).

## Hits

None yet.

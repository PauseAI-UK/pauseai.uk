# What next.config.ts imports can't import by `@/`

Size: S. Kind: small fix.

## Problem

Next loads `next.config.ts` before the site's `@/` imports resolve. It reads the alias in `next.config.ts` itself, but not in a file that one imports: there, `@/lib/x` is looked for as `./lib/x` beside the importing file, and `next typegen` fails with "Cannot find module './lib/x'", which names neither the alias nor the rule. So a file `next.config.ts` imports, such as `lib/politicians/photo-hosts.ts` or `lib/site-hosts.ts`, can import only by relative paths, or types alone, and everything it imports is held to the same. Nothing says which files those are until one of them gains an import.

## Fix

A check in `tests/checks/` that follows `next.config.ts`'s imports and fails on a `@/` import that isn't type-only in any file it reaches, saying why.

## Hits

- 2026-12-15: made the politicians' photo hosts come from each body's definition, which imports by `@/`; the type check failed in `next typegen`, and the hosts went back into a file with no imports, ~15 min

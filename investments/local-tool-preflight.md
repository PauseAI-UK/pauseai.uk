# Check local tools before starting the gate

Size: S. Kind: tools.

## Problem

Installing the JavaScript packages does not establish that a checkout can run its tests. The gate can finish its fast checks before discovering that Postgres commands or the matching Playwright browsers are missing. Serving a branch needs those tools too.

## Fix

Add a prerequisite check to worktree setup and the gate. Report missing Postgres commands and Playwright browser executables together, with the relevant setup instructions, before starting checks that depend on them.

## Hits

- 2026-12-03: a fresh macOS worktree passed the fast checks, then tests and the storyboard could not start without Postgres; a separate browser run also found its browser executable missing.
- 2026-12-28: in a container whose Postgres is reached only through `TEST_DATABASE_URL` in the local settings file, the gate can't pass. The `serverEnv` test in `scripts/fresh-database.test.ts` reads that file and expects no such setting, and `backup/`'s tests run `createdb` as the system's user, who has no role there. ~5 min to tell from a real failure.

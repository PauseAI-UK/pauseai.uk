# A build's old route types fail the typecheck

Size: S. Kind: small fix.

## Problem

`tsconfig.json` includes `.next/types/**/*.ts`, the route types a `next build` leaves in a checkout. They stay until the next build there, so after a checkout moves to a commit that has dropped a route, `npx tsc --noEmit` fails on `.next/types/validator.ts` ("Cannot find module '../../app/…/route.js'"), though the branch's own code is sound. The gate's fast checks stop there, and nothing in the errors says the files are left over.

## Fix

Have the gate's fast typecheck clear or regenerate `.next/types` when it's older than the checkout's commit, or have it say, when every error is in `.next/`, that the generated types are stale and how to clear them.

## Hits

- 2026-11-30: the gate's fast checks failed on a dependency update, on route types a build had left six days before; found the cause and removed `.next/types` by hand, ~5 min

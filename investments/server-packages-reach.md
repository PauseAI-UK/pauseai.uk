# Which packages the server bundles pictures no flow

Size: S. Kind: small fix.

## Problem

`scripts/storyboard-reach.mjs` takes `next.config.ts` as reaching no flow, as the build's settings mostly don't change what a page does. `serverExternalPackages` does: it decides whether a package is bundled, and a bundled package's class names are minified. A review after changing it carries every flow from the build before, so a change that breaks pages shows nothing until a `--full` review or CI.

## Fix

Have the reach map count a change to `serverExternalPackages` (or to `package.json`'s dependencies that Next leaves out of the bundle) as reaching the flows that the packages' importers reach, with a test.

## Hits

- 2026-12-09: switching the database driver, a review after adding `postgres` to `serverExternalPackages` ran no flow, so a second, full review was needed, ~15 min

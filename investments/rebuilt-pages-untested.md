# No test rebuilds a page as the live site does

Size: M. Kind: operations.

## Problem

The live site builds some pages ahead of time and rebuilds them in the background. No test does that. A fixture build reads a cookie on every call to an outside service, to find the storyboard flow's database (`lib/server/flow-database.server.ts`), so there the same pages are drawn for each request instead. A mistake that only a rebuild shows, such as reading the request's headers, or one between the bundles Next makes apart, passes every check and shows first on the live site.

## Fix

A check that builds the site without `DATA_FIXTURES`, with the network faked by a script Node loads first, then asks for each page built ahead of time once a service has begun to fail. It passes if each page is rebuilt and the failure is kept for the right organisation. Setting a page's `initialRevalidateSeconds` to 1 in `.next/prerender-manifest.json` saves waiting for it to go out of date.

## Hits

- 2026-12-30: a problem met while a page was rebuilt stopped the rebuild, on the live site only. Wrote the check above as scripts in `tmp/` to reproduce it, ~15 min. It also found that the organisation given to work was lost between two bundles, which the unit tests had passed.

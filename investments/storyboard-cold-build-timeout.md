# The storyboard gives up on a cold build

Size: S. Kind: tools.

## Problem

The storyboard's server has five minutes to build the site and start (`webServer.timeout` in `playwright.config.ts`). After a rebase, or anything else that empties the build's cache, the build can take longer than that on a busy machine. The review then stops with "Timed out waiting 300000ms from config.webServer", having run main's flows and none of the branch's.

What it prints then misleads: it still ends with a count of frames, every one of them "changed against main", and a link to a run's page, as if the flows had run.

Building first by hand (`node scripts/serve-fixture.mjs --port <port>`) and running the review once it's up works, as the review reuses a server built from the code as it is. An edit made while it builds makes that server out of date, and the review builds again.

## Fix

- Give a cold build longer, or build before Playwright starts and only then start its clock, so the limit is on the server starting.
- When the server never came up, say so in place of the frame counts, and write no run page.

## Hits

- 2026-12-03: the first review after a rebase onto main timed out on the build; found the cause by building by hand, then ran it again. ~15 min

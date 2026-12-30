# Where the storyboard's reach map is wrong

Size: M. Kind: tools.

## Problem

`scripts/storyboard-reach.mjs` works out which flows a change can reach. It's wrong in two directions.

**It reaches too little, so a review shows old frames as if they were current:**

- **The set-up.** The migrations, the fixture SQL and the storyboard's global set-up (`SET_UP`) count as reaching no flow, as a break there breaks every flow alike. But a fixture that adds a row, or a migration that changes what a view returns, changes frames without failing any, and the next review carries the frames from before it.
- **`serverExternalPackages`** in `next.config.ts`, which is in `SET_UP` too. It decides whether a package is bundled, which can break the pages that use it.
- **A run narrowed by hand** carries every other flow from the latest run, without asking whether anything has changed since. A full review does ask, main's merges included.

**It reaches too much, so a small change pictures every flow:**

- **A redirect.** The proxy answers PauseAI UK's redirects (`lib/redirects.ts`, `lib/content/pauseai-uk/redirect-addresses.ts`) and runs for every page, so one changed address reaches every flow.
- **A service's fake.** Each outside service has one (`lib/server/fixtures/fakes/`), which its binding imports, so a new path that one page asks for reaches every flow that uses the service: about 310 of 507 for Luma's. Splitting the fake doesn't help, as the binding still imports every part.

## Fix

The first two come first, as they hide a change rather than cost time:

1. When a `SET_UP` file has changed since the run a review would carry from, don't carry its frames: run the flows the branch reaches, as a first review would. Keep `SET_UP` reaching nothing against main, so a dependency bump still runs only the spot checks.
2. Count a change to `serverExternalPackages` as reaching the flows that the packages' importers reach.
3. Have a run narrowed by hand mark on its page the flows it carried from older code.

For what reaches too much, ask first whether the code can be laid out so that it doesn't. A special case in the map that compared the text of the organisations' entries was tried and closed (#738) for working round the architecture, and reading which redirects or which of a fake's paths changed would be the same kind of thing.

## Hits

- 2026-12-10: a fixture change to `connectLettersInbox()` left 24 frames showing the old fixture after a review, which ran none of the 913 flows; found by looking at the frames, then rerun with `--full`, ~35 min
- 2026-12-09: switching the database driver, a review after adding `postgres` to `serverExternalPackages` ran no flow, so a second, full review was needed, ~15 min
- 2026-12-02: the home page's "Campaigns menu" frame showed the hero's old "superhuman artificial intelligence" as this branch's change. It was taken from a review built before #562 changed the line, ~15 min to trace
- 2026-12-22: moving London's march page to a new address made the review plan every flow, 1,012 runs, for one changed address and one new redirect
- 2026-12-17: answering Luma's webhook list in its fake, for the Keys page alone, planned a review of 306 flows rather than the Keys page's few
- 2026-12-18: making a webhook in Luma's fake, kept in the flow's part of the calendar (`lib/server/fixtures/flow-luma.ts`), for the Keys page alone, planned a review of every flow

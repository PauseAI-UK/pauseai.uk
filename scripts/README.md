# Scripts

What each script here does. Run them from the repo root, through `npm run`
where there's an npm script. Each file's opening comment has the rest: its
switches, and how it works.

## Database

| Script                     | Run with                            | What it does                                                                                                               |
| -------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `db-reset.mjs`             | `npm run db:reset`                  | Wipes and remakes the local database `NETLIFY_DB_URL` names, with the test MPs and, with `DATA_FIXTURES=1`, the fake data. |
| `db-migrate.mjs`           | `npm run db:migrate`                | Applies the migrations the local database hasn't had yet.                                                                  |
| `db-schema.mjs`            | `npm run db:schema`                 | Rewrites `netlify/database/schema.sql` and `netlify/database/migrations.txt`. Run it with each new migration.              |
| `fresh-database.mjs`       | `node scripts/fresh-database.mjs`   | Makes an empty database with the migrations applied. The other database scripts and the tests use its functions.           |
| `link-supporters.mjs`      | run by `fresh-database.mjs`         | Links the fake data's records to supporters with the site's own linking.                                                   |
| `own-postgres.mjs`         | `npm run db:own`                    | Starts the checkout's own Postgres, in memory, and prints the variables that reach it.                                     |
| `fixture-urls.mjs`         | `npm run fixture-urls -- [<words>]` | Lists the staff pages of the fake data by name, each with its path.                                                        |
| `migrations-unchanged.mjs` | CI and the pre-push hook            | Fails if a migration already pushed has changed.                                                                           |
| `migration-order.mjs`      | CI, the gate and the pre-push hook  | Fails if a new migration isn't numbered after main's last, or `migrations.txt` is out of date. Says the next free number.  |

`docs/development.md` covers using them, and what the two migration checks are for.

## The gate

| Script                   | Run with                      | What it does                                                                                                |
| ------------------------ | ----------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `gate.mjs`               | `npm run gate`                | The CI gate: the fast checks on the files changed since `origin/main`, then what CI runs.                   |
| `typecheck.mjs`          | `npm run typecheck`           | The types, and a promise used where its value was meant, which no linter can check.                         |
| `packages-installed.mjs` | one of the gate's fast checks | Fails when `node_modules` isn't what `package-lock.json` says, as after a pull that brought a new lockfile. |
| `placeholders.mjs`       | `npm run placeholders`        | Fails while any file has placeholder copy, and lists each line (AGENTS.md, "Never write final copy").       |
| `lint-try.mjs`           | `npm run lint:try -- <rule>`  | Tries Oxlint rules before they're adopted, listing the lines each would flag.                               |
| `skip-dirs.mjs`          | imported by the checks        | The folders a check that walks the checkout passes over.                                                    |

`docs/testing.md`, "`npm run gate`", covers the gate.

## Tests and coverage

| Script                | Run with                                                          | What it does                                                                                                                                             |
| --------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test-changed.mjs`    | `npm run test:changed`                                            | Runs the Vitest tests for the files changed since `origin/main`, and lists what in those files isn't covered (`docs/testing.md`, "Coverage").            |
| `merge-coverage.mjs`  | CI's Test job                                                     | Merges the coverage of the parts CI splits the tests into, and fails on any file under 100%.                                                             |
| `coverage-ci.mjs`     | `npm run coverage:ci -- <run id>`                                 | Shows what CI's merged coverage leaves uncovered, by line, for a file that passes `npm test` here and fails CI's merge.                                  |
| `coverage-timing.mjs` | `npm run coverage:timing`                                         | Finds coverage that depends on timing: a branch reached in some runs of the tests and not others.                                                        |
| `query-costs.mjs`     | `npm run query-costs -- --storyboard` or `-- --full-size <tests>` | Lists the queries the flows' pages run that Postgres prices over JIT's threshold, or the slow queries of the tests named on a database of a year's size. |

`docs/database.md`, "How fast a query has to be", covers `query-costs.mjs`.

## Storyboard

| Script                       | Run with                                      | What it does                                                                                                           |
| ---------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `storyboard.mjs`             | `npm run storyboard`                          | The storyboard review, and the gate's storyboard: pictures the flows a change can reach, beside main's frames of them. |
| `storyboard-changed.mjs`     | `npm run storyboard:changed`                  | Prints the frames of the latest run that differ from main, are new or are gone, with the paths of their pictures.      |
| `copy.mjs`                   | `npm run copy`                                | Writes `test-results/copy.html`: each placeholder the branch adds or changes, with the frames that picture it.         |
| `reach.mjs`                  | `npm run reach`                               | Lists the site's files that reach the most storyboard flows, so the imports to narrow first are at the top.            |
| `storyboard-determinism.mjs` | `npm run storyboard:determinism`              | Pictures every gallery group twice, the second time moved down a little, and fails if any frame differs.               |
| `storyboard-reach.mjs`       | imported by `storyboard.mjs`                  | Works out which flows a change can reach, and so which a review runs.                                                  |
| `storyboard-store.mjs`       | imported by `storyboard.mjs`                  | Keeps each review's frames under the tree it pictured, for every worktree. Main's frames come from there.              |
| `storyboard-main.mjs`        | imported by `storyboard.mjs`                  | Works out which flows the suite has, which a partial run carries from the last, and which took pictures.               |
| `main-checkout.mjs`          | imported by `storyboard.mjs`                  | Main's checkout, a git worktree in your temp folder, where the review runs main's own suite.                           |
| `serve-main.mjs`             | started by `storyboard.mjs`                   | Builds and serves main on fixture data, from main's checkout, for `--this-suite-on-main` and for `measure-page.mjs`.   |
| `serve-fixture.mjs`          | Playwright's `webServer`, or by hand          | Builds this checkout on fixture data and serves it on the checkout's own port.                                         |
| `fixture-server.mjs`         | `storyboard.mjs`, `npm run test:storyboard`   | Stops this checkout's fixture server if it was built from other code, for Playwright to build afresh.                  |
| `record-requests.mjs`        | loaded into the server by `serve-fixture.mjs` | Keeps the address of every request the fixture build's server gets from each flow, as what the flow opened.            |
| `ci-parts.mjs`               | CI's Storyboard jobs                          | Deals CI's flows into its parts. On a pull request it deals only the flows the change can reach.                       |

`docs/storyboard.md`, "The storyboard", covers them.

## Worktrees and serving

| Script         | Run with                                     | What it does                                                                                                                             |
| -------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `worktree.mjs` | `npm run worktree -- <branch>`               | Adds `tmp/worktrees/<branch>` as a new branch from `origin/main`, with its dependencies installed (`docs/development.md`, "Worktrees").  |
| `serve.mjs`    | `npm run serve -- [<branch> \| <PR number>]` | Serves a branch's worktree on fixture data, to click around from another machine (`docs/development.md`, "Serving a branch").            |
| `widths.mjs`   | `npm run widths -- <path>...`                | Pictures pages of the branch `npm run serve` is serving at widths the storyboard doesn't, and writes them side by side to `tmp/widths/`. |

## Page speed

`measure-page.mjs`, run with `npm run measure -- <commit or address>...`, times a page loading on a simulated 4G connection for each version named, and sets them side by side (`docs/development.md`, "How fast a page loads"). Two modules serve it. `measure-http2.mjs` puts HTTP/2 in front of a build, as Netlify serves the site. `measure-replay.mjs` stands in for every other site the page fetches from, so no load reaches one.

## Content and data

| Script                           | Run with                                          | What it does                                                                                                                                                   |
| -------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `generate-ai-sentiment-data.mjs` | `npm run data:ai-sentiment`                       | Turns the AI Sentiment 2026 CSVs in `data/` into the JSON beside them. Run it after editing a CSV.                                                             |
| `detect-face-positions.mjs`      | `npm run data:story-image-detect-faces -- <file>` | Finds the face in a person's photo and sets their `imageStyle` in `lib/content/pauseai-uk/people.ts`. Always name the file: without one, it resets everyone's. |
| `hero-photos-avif.mjs`           | `npm run data:hero-photos`                        | Makes the AVIF copies and the blurred preview of each photo in the home page's hero. Run it after adding or changing a photo.                                  |
| `freeze-photos.mjs`              | `npm run data:freeze-photos`                      | Makes the copies of Safe AI Alliance US's photos and logos that its page serves. Run it after adding or changing a photo.                                      |
| `geonames-cities.mjs`            | `npm run data:cities`                             | Makes the list of the world's cities a form offers, `data/geonames-cities.json`, from GeoNames' files. Run it to bring the list up to date.                    |
| `march-preview.mjs`              | `npm run march:preview`                           | Remakes the march page's link preview from the dev server. Run it after changing the march's date, time or route, or the hero.                                 |
| `briefing-images.mjs`            | `node scripts/briefing-images.mjs <file.html>`    | Makes a week's briefing's pictures from its designer's HTML (`docs/briefings-and-marches.md`, "Adding a week's briefing").                                     |
| `whatsapp-verify-token.mjs`      | `npm run whatsapp:verify-token`                   | Prints the verify token for WhatsApp's webhook, to paste into the App Dashboard.                                                                               |

## Investments

`investments.mjs`, run with `npm run investments`, lists the items in `investments/`, most hits first, and writes the same list to `investments/ranked.txt` (`investments/README.md`).

`friction-sweep.mjs`, run with `npm run friction-sweep`, reads Claude Code's session logs for this repo on your machine, and counts by week what sessions did by hand that a tool should do, and the rebase conflicts in each file. `MEASURES`, at its top, lists what it counts. The logs hold private data, so it writes only counts and the paths of files in the repo, to `tmp/friction-sweep.txt`.

## Tests and types

The `*.test.ts` files test the scripts beside them, in the Vitest node
project. The `.d.mts` files give the scripts' functions types, for the
TypeScript that imports them.

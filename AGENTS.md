# Agent notes

Read `README.md` first. It links the docs in `docs/`, including the code's structure, where new code goes and the rules for it (`docs/code-structure.md`), test policy (`docs/testing.md`) and the style guide (`docs/style-guide.md`). Plans for work in progress are in `plans/`. They're temporary, deleted when the work is done, so nothing references them (`plans/README.md`).

## Log friction in `investments/`

`investments/` holds technical investment, the work that would make the code easier to change or the site safer to run: architecture refactors, operations, small fixes and missing tools, one file each. It isn't for features or for bugs in what the site does for people: tell the person you're working with about those instead. When one costs you time (a script in `tmp/` you'd want again, the same edit in many places, a flaky test, a long wait on a check, a bug the design made easy), add a dated line under its "Hits", or start a file for it. `investments/README.md` says how, and `npm run investments` lists the most hit. When your work fixes part of an item, or finds its cause, always rewrite its file to say only what's left: its Problem and Fix as things stand, without the hits for what's fixed. Delete the file if nothing's left (`investments/README.md`, "Keeping a file true"). Nothing private goes in a hit, and nothing about how you used production services or the database.

Commit a hit on the branch where you found it, as soon as it's written, and push it if the branch has a PR, so it merges with that PR rather than being left behind in a working tree.

## Comments describe the code as it is

A comment says what the code does and why, as it stands. It doesn't tell the code's history: not what it replaced, what changed or moved, what it used to do, or which plan or PR brought it. That belongs in the commit message. Write "Every field is the kit's", not "Fields now come from the kit instead of each form's own". The same goes for docs. The rest of the rules (no counts that go stale, explain once at the definition, what a test fixture's comment says) are in `docs/code-structure.md`, "Comments".

## Claude Code's settings

`.claude/settings.json` sets `CLAUDE_CODE_THRIFTY_SONIC=0`, which turns off an experiment in Claude Code's auto mode that tells agents to read with `cat` and edit with `sed` or scripts rather than the Read and Edit tools. Edit is safer: it needs the file read first and an exact match, and shows a diff. The variable isn't documented, so if a session's instructions still steer you to Bash, say so.

## Scratch files

Put throwaway scripts, logs and screenshots in `tmp/` at the repo root (to screenshot the site, see "Screenshots" below). It's gitignored, and scripts there can import the project's `node_modules` (e.g. `@playwright/test`, `sharp`). Long-running checks, such as probing the site in Chromium, Firefox and WebKit, can run in the background and write their output there.

## Worktrees

`npm run worktree -- <branch>` starts a new branch from `origin/main` in `tmp/worktrees/<branch>`, with its dependencies installed, and prints the ports its storyboard serves on (`docs/development.md`, "Worktrees"). Each checkout's storyboard has its own ports and databases, so worktrees can run it at once.

## Serving a branch

When the person you're working with asks for a branch to be served, run `npm run serve -- <branch or PR number>` in the background. Once it says it's serving, give them the link it prints: by then it has checked the link in Firefox (`docs/development.md`, "Serving a branch"). Leave it running until they're done with it, then stop it with `--stop`. It builds into a folder of its own, so it keeps running beside a storyboard review or the gate ("The CI gate", below).

Link to a page that shows what the branch changes, such as the staff page of a fixture record it affects, rather than the home page or `/staff/login`: the login appears over any staff page, with buttons to log in. Open the link first to check it shows the change.

## The CI gate

```bash
npm run gate                      # the fast checks on the files you changed, then everything CI runs
npm run gate -- --fast            # the fast checks alone: Prettier, Oxlint and Stylelint on the changed files, the types, the migrations' order, and whether the installed packages are the lockfile's
npm run gate -- --no-storyboard   # everything but the storyboard
npm run gate -- --only test       # one group or more of checks, test and flows, nothing else
```

To rerun part of the gate, such as the tests after a fix, use `--only` rather than `npm test` or a linter by itself: the gate's status (`tmp/gate/status.json`) records only what runs through the gate, and `--only` keeps the other groups' results from the last gate on the same commit. Read that file to see where the branch stands: each group passed, failed, running or not run, and the commit it's for (`docs/testing.md`, "The gate's status").

Claude Code's status line ([`statusLine`](https://code.claude.com/docs/en/statusline)) can show that file, and the storyboard's progress, beneath the prompt. If the person you're working with doesn't have one showing them, offer to set it up.

The branch isn't done until `npm run gate` exits 0. It takes the files changed since the branch left `origin/main`, committed or not, formats them with Prettier and checks them, and stops there if a check fails. Then it runs what CI runs (`.github/workflows/ci.yml`) in parallel, as CI's jobs do:

- the types, then the storyboard: the review (below), of the flows your change can reach, so the gate's run counts as a review and a review's as the gate's;
- `npm test`, with the coverage gate, failing on a query too costly for CI's Postgres (`docs/code-structure.md`, "How fast a query has to be");
- the four linters, then the placeholder check, one after another;
- the backup Worker's package.

On a machine with few cores or already busy, the storyboard waits for the rest instead (`docs/testing.md`, "`npm run gate`").

Each checkout has a Postgres of its own, in memory, which its tests and storyboard start when they first need it, so another checkout's writes don't slow their databases; the gate gives the backup Worker's tests one of their own (`docs/testing.md`, "Where Postgres is").

Each command has a time limit and a log in `tmp/gate/`. While they run, a line a minute says which are still running and whose log has gone quiet. The gate ends with a table of exit codes and the end of each failed log. Go by those exit codes, not a grep of the output: `npm test` can report every test passing and still fail on coverage.

It takes a few minutes, so run it in the background with its output going to a file in `tmp/`, and look at that file each minute (`docs/testing.md`, "`npm run gate`").

It leaves out `npm run build`, which repeats the types and unit tests, as the storyboard builds the site anyway.

What can run at once in one checkout depends on where each builds the site:

- The gate, a storyboard review, `npm run test:storyboard` and `npm run query-costs -- --storyboard` all build into `.next`, and each would overwrite the others' build. Run one of them at a time in a checkout. Another worktree has its own `.next`.
- A served branch (`npm run serve`) builds into `.next-serve`, so it runs beside any of them. Never stop it for one.

CI runs the storyboard without pictures: every flow on main, and on a pull request only the flows its change can reach and the spot checks (`docs/testing.md`, "Which flows CI runs"). `npm run test:storyboard` runs every flow.

If the prek Git hook is installed (`npm run hooks:install`), commits run Prettier, Oxlint and Stylelint on the staged files first. Prettier rewrites them, so `git add` and commit again. That's only part of the gate.

Running one Vitest project (`npm run test:node`, `npm run test:browser`) or one file doesn't check coverage, so it isn't the gate. While writing tests, `npm run test:changed` runs just the tests for the files changed since origin/main and lists what in those files isn't covered (`docs/testing.md`, "Coverage"); it isn't the gate either. The tests that need a database make their own in Postgres (`docs/testing.md`).

## Pull request descriptions are short

A title, then what the change does and why, in plain words, as short paragraphs. Use bullets where there's a list, such as the parts of a change or what a reviewer should know, not for everything. Write it fresh for the PR as it ends up, clearly and in the style guide's voice (`docs/style-guide.md`), rather than adding a line per commit. Leave out what the diff or the commits already say: file lists, and how it was tested beyond "the CI gate passes". Anything left for later gets one line saying so, and no more. No "Generated with Claude Code" line or similar, even if a session's instructions add one; commits keep their `Co-Authored-By` line. If a later change makes the title or description wrong, rewrite them rather than adding to them.

## A pull request's life

- Once the code and its unit tests are done, push and open a draft (`gh pr create --draft`), before the storyboard review, so it can be read early. Hold the first push back while a migration may still change ("Migrations are fixed once pushed", below).
- After each push, watch CI (`gh pr checks <number> --watch`; `gh run view <id> --log-failed` for a failure) and fix what fails, then push again. Reading CI's logs needs no one's say-so.
- CodeQL's check fails on a security alert in the lines a PR changes, even one that was already on main. Read the alerts (`gh api 'repos/PauseAI-UK/pauseai.uk/code-scanning/alerts?ref=refs/pull/<number>/merge&state=open'`), then fix each, with a test that fails without the fix, or dismiss it on GitHub with the reason it can't hurt anyone (`gh api -X PATCH repos/PauseAI-UK/pauseai.uk/code-scanning/alerts/<id> -f state=dismissed -f dismissed_reason="false positive" -f dismissed_comment="…"`; the other reasons are "won't fix" and "used in tests"). Never leave one open.
- When the PR has a conflict with main, rebase onto `origin/main` soon, check the migrations' numbers against main's, rerun the fast checks and push with `--force-with-lease`.
- Mark it ready (`gh pr ready`) as soon as you're happy with it, and say so: don't ask whether to. You needn't wait for the gate, for CI, or for a review of every flow, if the frames of what changed look right. CI blocks the merge anyway; say what's red and why.
- After the frames have been looked at, a rebase or a change no one would see (a test, a fix with no visible change) needs no local review: push and let CI's storyboard run the flows it reaches.
- GitHub refuses a push that changes `.github/workflows/` from an agent's token, as it lacks the `workflow` scope. GitHub refuses the whole push, so keep such a change in the branch's last commit, push the commits before it (`git push origin HEAD~1:<branch>`), and tell the person you're working with, who pushes the rest.
- Never merge a PR, and never push to main.

## A bug is reproduced before it's fixed

- A bug found by reading the code, such as in a review, gets a test first: see it fail on the code as it is, then fix the code and see it pass. Say in the PR that each fix has a test that failed without it.
- When something misbehaves in production, reproduce it before shipping a fix, rather than opening a PR for each guess. Use fake data first: a test, or a script in `tmp/`, running the site's code on fixtures shaped like production's (its sizes, duplicates and slow services). Read-only queries of production can show what shape that needs. A copy of production's database is a last resort: ask first, and delete it, and anything else downloaded, once production is working ("The repo is public", below).

## Errors

`docs/code-structure.md`, "Errors", has the rules in full. The helpers to reach for:

- **A caught error** is rethrown, or reported with `problem()` as one of its feature's declared problems (`defineProblems()` in the feature's copy file), never as a sentence written in place. A problem's values are IDs, counts and fixed codes, never anyone's name or address.
- **An outside service** fails as an `OutsideFailure`, and a caller asks its `kind`, never reads its words. Code that carries on without the service uses `orFallback()`. Sending something a run has taken goes through `sendWithCare()`. An error kept in a column is kept with `keptError()`.
- **A form's server code** answers `{ ok: true, … }` or `refused(reason)` (`lib/form-result.ts`). The reason is a code, and its words are in the feature's copy.
- **A staff Server Action** never returns quietly on input it can't use. It throws on a field its own form fills in, such as an id (`ownId()` and the other readers in `lib/staff-forms.ts`). It answers a reason for what staff typed. It answers `"gone"` for a thing deleted since the page loaded.
- **A staff form** that sends a Server Action is a `ResultForm` with a `<Refusal />` in it (`app/(staff)/staff/_components/ui/ResultForm.tsx`). Anything else in the browser that calls the server goes through `useSave` (`components/ui/useSave.ts`), or for a route, `lib/ask-server.ts`.

The types, Oxlint and `tests/checks/` hold most of this, and each failure says what to use instead. What they can't check is judgement: which `kind` a failure is, whether an error should be caught at all, and whether an action's bad input is the form's own doing (throw) or staff's (a reason).

## A new data structure gets a plan first

Before a change adds a table, or changes what tables hold or how they relate, ask the person you're working with whether to write a plan first, and wait for their yes to the structure before writing the migration. The plan (`plans/`, `plans/README.md`) says in plain words:

- each table, and what one row of it is, in the words the site's pages use;
- a small example, as rows a real case would have;
- what isn't stored, and is worked out each time instead;
- what a person sees on the pages because of it.

Don't fit a new thing into the tables that happen to be there. These are signs of a structure bolted on:

- the same thing kept in two places, with rules to keep them in step;
- two of a kind kept in two shapes, such as one as columns on a row and the other in a table of its own;
- something people name and pick that no table holds, so it's worked out from other rows each time;
- meaning written into a name, such as who something is for.

When you see one, in your own change or in the code you're adding to, stop and say so, rather than build on it.

## Migrations are fixed once pushed

Pushing a branch with an open PR makes a deploy preview, and Netlify applies its migrations to that preview's database, as it does to production's on deploy. It refuses a migration changed since it was applied, which fails the deploy. So once a migration has been pushed, it can't be edited, even if the branch hasn't merged.

So don't push a migration early. If the branch has a migration that may still change, or you think it may need another, settle the schema first and push once it's settled: the first push of the branch waits for that, however far along the rest of the work is. Every migration on a pushed branch is final.

`scripts/migrations-unchanged.mjs` checks this: CI's "Types, migrations" job fails if a migration on main or in the branch's last push has changed, and the prek pre-push hook (`npm run hooks:install`) stops the push before it gets that far.

Before changing a migration, `git fetch`, then check whether it's on the remote branch or main (`git log origin/<branch> origin/main -- netlify/database/migrations/<file>`, or `git show origin/<branch>:<path>` to see the version pushed):

- If it's there, add a new migration, numbered after the last, and leave the pushed file exactly as it was.
- If it's only local, edit it.

Either way, run `npm run db:schema` and commit `schema.sql` and `migrations.txt` with the migration (`docs/development.md`, "Adding a migration").

A new migration must be numbered after main's last when the branch merges: Netlify refuses one out of order, failing the deploy. A PR's migrations are consecutive numbers. Its first comes after main's and every open PR's. Each one after follows its own last, even if another open PR has taken that number since: never skip over another PR's number, as that interleaves the two PRs' migrations, and whichever merged second would fail. When two open PRs clash, or main catches up with a PR's migrations, they're renumbered to follow main's last (for a clash, the PR that merges second). If they've been pushed, that takes a new branch and a new PR: a pushed migration can't be renamed, and the old PR is closed. `scripts/migration-order.mjs` checks the order in CI's "Types, migrations" job, the gate and the pre-push hook, warns of a clash, and says the number to take next, as `npm run worktree` does.

`npm run db:schema` also writes `netlify/database/migrations.txt`, the list of every migration, so that two PRs that each add one conflict. When yours conflicts there, rebase and run it again (`docs/development.md`, "The list of migrations").

A PR with a migration carries the `migration` label, so the open PRs whose merge order matters can be seen at a glance: `gh pr create --label migration`, or `gh pr edit <number> --add-label migration` when a migration joins a PR that's already open.

## The storyboard

`tests/storyboard/` is one Playwright suite that drives every flow on fixture data (`docs/testing.md`, "The storyboard"). A spec file is a section, a test is a flow, and each `await frame(page, "caption")` is a frame. A frame is a caption and, in the review, a screenshot: of the whole page when it's at the top, or of the window once it's scrolled or while a menu or dialog is open. A spec file declares its section's name and place on the review page (`export const section: Section = …`, after its imports). `docs/testing.md`, "What the storyboard covers", lists what each section drives; a new spec file or route handler needs a line there.

- Every new interactive behaviour goes in a flow, existing or new, with a frame after each thing a person would see. A PR without it isn't done.
- A flow is told in words anyone who has used the site would follow: its title just names it ("The letter bounces"), each caption says what its frame shows ("The email staff get"), and `story("…")` lines, at the start and between the frames, say what happens and why (`docs/testing.md`, "How a flow is told").
- Flows stay small: one thing a person does, about ten frames at most. Every flow stands alone: its own database (the `flowDatabase` fixture), a fixed clock, unique identifiers.
- Before saying a change is done, run the review and look at every changed frame on both viewports.
- An icon, badge or number put beside words: look at its frame zoomed in, its middle level with the words', before saying it's done. Stylelint keeps `vertical-align` to vetted files (`docs/style-guide.md`, "Lining something up with words"). It never fails on a difference, so it proves nothing until you've looked. Say in the commit or PR what changed. Finish on a review run after your last change, so the latest run is one a person can open and check too, and say which run it is by its page, not its folder: `test-results/storyboard/runs/<when>/index.html`, after `tmp/worktrees/<branch>/` in a worktree.
- `npm run storyboard` pictures only the flows that the files your branch changes from main can reach, and those new to the suite, and its page shows only those; with nothing to picture, it runs nothing (`docs/testing.md`, "Which flows a review runs"). It runs main for the same flows, if their frames aren't kept. A second review carries from the first the flows nothing since reaches. A migration, the seed data, `package.json` and the build's settings picture no flow by themselves, as the spot checks and unit tests cover them; the proxy or instrumentation pictures every desktop flow. What main merged doesn't count, so a rebase reruns only what main's merges and your change both reach. `--plan` says what a review would picture and run, and why.
- The review is for looking at what a change does to the pages, and doesn't check the flows it leaves out. When a change might break flows it doesn't reach, run `npm run test:storyboard` too: every flow, without pictures. CI on a pull request runs only the flows a change reaches, so a flow the map misses breaks on main, after the merge.
- A check waits up to 15 seconds, so a change that breaks many flows takes a long time to fail them all. Watch a review's output as it runs, and once several flows fail on the same thing, stop it and fix that, rather than waiting for the end (`docs/testing.md`, "Long runs in the background").
- When a review pictures flows a change can't reach, such as every flow for one deleted picture, `scripts/storyboard-reach.mjs` has a flow's dependencies wrong. Fix it on your branch at once, with a test, rather than logging it in `investments/`: `npm run reach -- --branch` says which changed file reaches the most.
- When the reach is real, through imports, but far wider than the change, take it as a prompt to separate concerns: split the module that pulls in too much, so the next change reaches less, even if this review stays large (`docs/testing.md`, "Which flows a review runs").
- If a review says it couldn't place a file, teach `scripts/storyboard-reach.mjs` what that kind of file reaches. If it says a server was already up, that's one named with `--server`, or another checkout's: its flows aren't recorded as this code's, so the next review runs them all again.
- A flaky flow, or a frame that differs between two runs of the same build, is fixed, never retried, skipped or masked. No stored baselines, no gate on pixels.
- Any flaky test, Vitest or Playwright, is fixed at once, in whatever branch finds it, even when the branch has nothing to do with it (`docs/testing.md`, "Rules for new code").

```bash
npm run storyboard                # the flows a change can reach, both viewports, screenshots, against main's frames (where this branch left origin/main), then opens the run's page (test-results/storyboard/index.html leads to the newest)
npm run storyboard -- --no-open   # the same, leaving the page closed
npm run storyboard -- --plan      # which flows a review would run, and why, running none
npm run storyboard:changed        # the latest run's changed frames: new, gone or different from main's, with each one's caption, page and PNGs; then every frame of each flow main is missing (new here, or failed on main)
```

To review a run, list its changed frames with `npm run storyboard:changed` (or add `--changed` to the run) and open each one's PNGs with the Read tool, those of the flows main is missing too, rather than reading `storyboard.json` with a script of your own.

## Screenshots

To see a page or a step of a flow, use the storyboard, not a script of your own. It builds the site on fixture data and waits for each page to settle, and any flow can get you logged in, partway through a form or past a bounce. Pick a section (spec file) and a flow (`-g`, a regex on the test's title; `public-pages` titles each test with its route):

```bash
npm run storyboard -- --no-main --no-open --paths public-pages -g '/donate$'   # one page, both viewports
npm run storyboard -- --no-main --no-open --paths --phone campaigns -g ZZ99ZZ   # a flow, every frame
```

- `--no-main` leaves main out: the branch's frames alone. Drop it to see main beside the branch.
- `--desktop` or `--phone` picks one viewport.
- `--paths` prints each frame's caption and PNG path, to open with the Read tool.

Each run gets its own folder, so the review someone has open is never changed. A narrow run carries the rest of the latest review rather than clearing it.

Main's frames are main's own: its suite, run on its build. They're kept by main's tree for every worktree, so main runs a flow once for each commit of main, when a review first pictures it (`docs/testing.md`, "Main's frames are main's own"). So a frame that differs shows everything the branch changes, a flow's steps as well as the site, and a flow or caption the branch renames shows as one gone and one new.

The fixture server's port comes from the checkout's path, and the storyboard refuses a server built from another checkout. It reuses this checkout's server only if it was built from the code as it is, and stops one built before a change (`scripts/fixture-server.mjs`).

If no flow reaches what you need, add a `frame()` to one, or add a flow (see above), rather than writing a script in `tmp/`.

To see a component, use the component gallery (`/gallery`, fixture builds only; `docs/testing.md`, "The component gallery"). Every component has an example there, a page per group, and the gallery section has a flow per group, with a frame of each component:

```bash
npm run storyboard -- --no-main --no-open --paths gallery -g 'gallery: ui$'   # the UI kit, both viewports
```

A new component gets its example in a `Component.gallery.tsx` beside it, or in `app/(tools)/gallery/_examples/` outside a staff feature's folder (`tests/checks/gallery.test.ts` fails otherwise; `docs/testing.md`, "The component gallery"); look at it there before saying it's done. Check the gallery before writing a component or CSS, too: what you need may exist, or need only a variant (`docs/style-guide.md`). Something that looks like what's already on the site uses its code, never a copy of its CSS; a copy you find, however small, is made one shared component on your branch (`docs/style-guide.md`, "One look, one piece of code").

## Every change needs 100% test coverage

**Every file must stay at 100% coverage: branches, statements, functions and lines.** Branches matter most: every `? :`, `??`, `||`, `&&` and `if` needs a test for each way it can go. A test for the obvious path isn't enough. CI fails otherwise (`thresholds: { 100: true, perFile: true }` in `vitest.config.mts`), and coverage-ignore comments are banned.

Before you say a change is done, run `npm test`. That's both Vitest projects with the coverage gate, as CI runs it. A plain `vitest run` doesn't check coverage, so it can pass while CI fails. Write the tests along with the code, not afterwards. See `docs/testing.md`, "Coverage".

## Never write final copy

People write the words visitors and recipients read: page text, letters, emails, form labels and messages. When code needs copy that doesn't exist yet, write a placeholder: a draft in plain English that starts with ⁂, e.g. "⁂ Import the calendar now", so a person can see what the words must say and it can't be mistaken for the real thing.

A placeholder is still a draft someone reads, so it follows the style guide ("Interface text"): plain sentences, without a colon that sets something up and then delivers it ("sends its own emails: mainly Critical Alerts"), which reads as machine-written.

`npm run placeholders` fails while ⁂ appears anywhere in the repo outside this file, and names each line. CI and the gate run it, so placeholders can't be merged by accident. Netlify's build doesn't, so a branch with placeholders still gets a deploy preview. It isn't one of the tests, so while a branch's copy waits, `npm test` still checks its coverage: only the placeholder check's own row of the gate's table fails.

After every storyboard review of a branch with placeholders, run `npm run copy` and give the person you're working with the page it writes, so they can see the copy waiting for approval: it writes one page, `test-results/copy.html`, with each placeholder the branch adds or changes, its file and line, and the frames that picture it (`docs/testing.md`, "The copy to approve").

## The repo is public

Anyone can read this repo and its history, so nothing private goes in it: not in code, tests, fixtures, docs, plans or commit messages. That means no supporter's, volunteer's or constituent's name, email, phone number, postcode or address, no text of their letters or emails, and no secrets or tokens. When an example needs a person, make one up (Jane Smith, jane.smith@example.com). Real data you look at while working, from the database, Gmail, Postmark or Airtable, stays in `tmp/`, which is gitignored, or the scratchpad. Public figures in their public role, such as an MP and their office address, are fine.

## WhatsApp: Meta's docs only

The site talks to Meta's Cloud API directly (`lib/server/outside-services/whatsapp.server.ts`), so for anything about WhatsApp read Meta's own developer docs, never a reseller's (360dialog, Bird, Twilio and the like), whose pages describe their own services. Meta's pages are built in the browser, so they fetch empty; add `.md` to a page's address to get its text, e.g. `curl -sL https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews.md`. If Meta's docs don't say, say so, and test it with a real send.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

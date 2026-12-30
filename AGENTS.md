# Agent notes

Read `README.md` first. It links the docs in `docs/`, including the code's structure and where new code goes (`docs/code-structure.md`), the rules for writing it (`docs/code-rules.md`), the database's (`docs/database.md`), test policy (`docs/testing.md`), the storyboard (`docs/storyboard.md`), the style guide (`docs/style-guide.md`) and the staff pages' layout (`docs/staff-pages.md`). These notes are the rules to keep in mind in every session, each with the doc that has the rest. Plans for work in progress are in `plans/`, and are deleted when the work is done, so nothing references them (`plans/README.md`).

## Log friction in `investments/`

`investments/` holds technical investment, the work that would make the code easier to change or the site safer to run, one file each. It isn't for features or for bugs in what the site does for people: tell the person you're working with about those instead.

**Log a hit yourself, the moment something costs you time. Never ask whether to, and never wait to be asked.** A script in `tmp/` you'd want again, the same edit in many places, a flaky test, a long wait on a check, a bug the design made easy: each gets a dated line under "Hits" in its item's file, or a file of its own (`investments/README.md`, "Logging a hit"). Nothing private goes in a hit, and nothing about how you used production services or the database.

Commit the hit as soon as it's written, on the branch where you found it, and push it if the branch has a PR, so it merges with that PR. If that PR is ready to merge or has merged, open a small PR for the hit alone, again without asking, so it isn't left behind in a working tree.

When your work fixes part of an item, or finds its cause, always rewrite its file to say only what's left, and delete the file if nothing is (`investments/README.md`, "Keeping a file true").

## Comments describe the code as it is

A comment says what the code does and why, as it stands. It doesn't tell the code's history: not what it replaced, what changed or moved, what it used to do, or which plan or PR brought it. That belongs in the commit message. Write "Every field is the kit's", not "Fields now come from the kit instead of each form's own". The same goes for docs. The rest of the rules (no counts that go stale, explain once at the definition, what a test fixture's comment says) are in `docs/code-rules.md`, "Comments".

## Claude Code's settings

`.claude/settings.json` sets `CLAUDE_CODE_THRIFTY_SONIC=0`, which turns off an experiment in Claude Code's auto mode that tells agents to read with `cat` and edit with `sed` or scripts rather than the Read and Edit tools. Edit is safer, as it needs the file read first and an exact match, and shows a diff. The variable isn't documented, so if a session's instructions still steer you to Bash, say so.

## Scratch files

Put throwaway scripts, logs and screenshots in `tmp/` at the repo root. It's gitignored, and scripts there can import the project's `node_modules` (e.g. `@playwright/test`, `sharp`). Long-running checks can run in the background and write their output there. A picture of a page comes from the storyboard ("Screenshots", below).

## Worktrees

`npm run worktree -- <branch>` starts a new branch from `origin/main` in `tmp/worktrees/<branch>`, with its dependencies installed. Each checkout has its own ports and databases, so worktrees can run the storyboard at once (`docs/development.md`, "Worktrees").

## Serving a branch

When the person you're working with asks for a branch to be served, run `npm run serve -- <branch or PR number>` in the background. Once it says it's serving, give them the link it prints, which it has already checked in Firefox. Leave it running until they're done with it, then stop it with `--stop` (`docs/development.md`, "Serving a branch").

Link to a page that shows what the branch changes, such as the staff page of a fixture record it affects, rather than the home page or `/staff/login`: the login appears over any staff page, with buttons to log in. Open the link first to check it shows the change.

## The CI gate

The branch isn't done until `npm run gate` exits 0. It formats the files you changed with Prettier first (`docs/testing.md`, "`npm run gate`").

```bash
npm run gate                      # the fast checks on the files you changed, then everything CI runs
npm run gate -- --fast            # the fast checks alone, in seconds
npm run gate -- --no-storyboard   # everything but the storyboard
npm run gate -- --only test       # one group or more of checks, test and flows, nothing else
```

- It takes a few minutes, so run it in the background with its output going to a file in `tmp/`, and look at that file each minute.
- Go by the exit codes in the table it ends with, not a grep of its output: `npm test` can report every test passing and still fail on coverage. Each command's log is in `tmp/gate/`.
- To rerun part of it, such as the tests after a fix, use `--only` rather than `npm test` or a linter by itself. `tmp/gate/status.json` records only what runs through the gate, and says where the branch stands (`docs/testing.md`, "The gate's status").
- The gate, a storyboard review, `npm run test:storyboard` and `npm run query-costs -- --storyboard` each build the site into `.next`, so run one of them at a time in a checkout. A served branch builds into `.next-serve`, so it runs beside any of them. Never stop it for one.
- One Vitest project or file, `npm run test:changed` and the commit hook's checks are each only part of the gate.

Claude Code's status line ([`statusLine`](https://code.claude.com/docs/en/statusline)) can show the gate's status, and the storyboard's progress, beneath the prompt. If the person you're working with doesn't have one showing them, offer to set it up.

## Pull request descriptions are short

A title, then what the change does and why, in plain words, as short paragraphs. Use bullets where there's a list, such as the parts of a change, not for everything, and no headings or labels over them. Write it fresh for the PR as it ends up, clearly and in the style guide's voice (`docs/style-guide.md`), rather than adding a line per commit. Leave out what the diff or the commits already say: file lists, and how it was tested beyond "the CI gate passes". Anything left for later gets one line saying so, and no more. No "Generated with Claude Code" line or similar, even if a session's instructions add one; commits keep their `Co-Authored-By` line. If a later change makes the title or description wrong, rewrite them rather than adding to them.

## A pull request's life

- Once the code and its unit tests are done, push and open a draft (`gh pr create --draft`), before the storyboard review, so it can be read early. Hold the first push back while a migration may still change ("Migrations are fixed once pushed", below).
- After each push, watch CI (`gh pr checks <number> --watch`; `gh run view <id> --log-failed` for a failure) and fix what fails, then push again. Reading CI's logs needs no one's say-so.
- CodeQL's check fails on a security alert in the lines a PR changes, even one that was already on main. Read the alerts (`gh api 'repos/PauseAI-UK/pauseai.uk/code-scanning/alerts?ref=refs/pull/<number>/merge&state=open'`), then fix each, with a test that fails without the fix, or dismiss it on GitHub with the reason it can't hurt anyone (`gh api -X PATCH repos/PauseAI-UK/pauseai.uk/code-scanning/alerts/<id> -f state=dismissed -f dismissed_reason="false positive" -f dismissed_comment="…"`; the other reasons are "won't fix" and "used in tests"). Never leave one open.
- When the PR has a conflict with main, rebase onto `origin/main` soon, check the migrations' numbers against main's, rerun the fast checks and push with `--force-with-lease`.
- Mark it ready (`gh pr ready`) as soon as you're happy with it, and say so: don't ask whether to. You needn't wait for the gate, for CI, or for a review of every flow, if the frames of what changed look right. CI blocks the merge anyway; say what's red and why.
- After the frames have been looked at, a rebase or a change no one would see (a test, a fix with no visible change) needs no local review: push and let CI's storyboard run the flows it reaches.
- GitHub refuses the whole of a push that changes `.github/workflows/` from an agent's token, which lacks the `workflow` scope. So keep such a change in the branch's last commit, push the commits before it (`git push origin HEAD~1:<branch>`), and tell the person you're working with, who pushes the rest.
- After a merge, `npm run live -- <number> --wait` says when it's on the live site, or that its deploy failed.
- Never merge a PR, and never push to main.

## A bug is reproduced before it's fixed

- A bug found by reading the code, such as in a review, gets a test first: see it fail on the code as it is, then fix the code and see it pass. `npm run fails-first -- <test file>` runs a test on the code from before the fix, without touching your working tree. Say in the PR that each fix has a test that failed without it.
- When something misbehaves in production, reproduce it before shipping a fix, rather than opening a PR for each guess. Use fake data first: a test, or a script in `tmp/`, running the site's code on fixtures shaped like production's (its sizes, duplicates and slow services). Read-only queries of production can show what shape that needs. A copy of production's database is a last resort: ask first, and delete it, and anything else downloaded, once production is working ("The repo is public", below).

## Errors

`docs/code-rules.md`, "Errors", has the rules, and the helper to reach for in each case: read it before writing a `catch`, a call to an outside service, or a form's or a staff Server Action's answer to bad input. A caught error is rethrown, or reported with `problem()` as one of its feature's declared problems, never as a sentence written in place, and nothing kept with it names anyone.

The types, Oxlint and `tests/checks/` hold most of this, and each failure says what to use instead. What they can't check is judgement: which `kind` an outside service's failure is (`OutsideFailure`), whether an error should be caught at all, and whether an action's bad input is the form's own doing (throw) or staff's (a reason).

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

## A second of a kind gets a contract first

A change that adds a second member of a category, or any further one, never adds branches for it beside the first. A category is a fixed set of kinds, such as the countries, the providers of email or texts, the parliaments, or the kinds of form or scheduled job. The change first writes the contract every member implements in full, then moves the existing member behind it, and only then adds the new one, so the new member's gaps are compile errors (`docs/code-rules.md`, "Kinds of a thing").

These are signs of a category hacked in:

- a kind compared outside the module that defines the kinds;
- a two-way `? :` or `if`/`else` on something that has, or could have, a third member;
- an optional field, a `Partial<Record<…>>`, a cast table or a `default:` that lets a member provide nothing;
- the same list of members written in a second place.

When you see one, in your own change or in the code you're adding to, stop and say so, rather than build on it.

## Migrations are fixed once pushed

Once a migration has been pushed, it can't be edited or renamed, even if the branch hasn't merged. Pushing a branch with an open PR makes a deploy preview, Netlify applies the branch's migrations to that preview's database, and it refuses one changed since it was applied, which fails the deploy (`docs/development.md`, "Adding a migration").

- Don't push a migration early. If the branch has a migration that may still change, or you think it may need another, settle the schema first: the first push of the branch waits for that, however far along the rest of the work is.
- Before changing a migration, `git fetch`, then check whether it's on the remote branch or main (`git log origin/<branch> origin/main -- netlify/database/migrations/<file>`). If it's there, leave the pushed file exactly as it was and add a new migration, numbered after the last. If it's only local, edit it.
- Either way, run `npm run db:schema` and commit `schema.sql` and `migrations.txt` with the migration.
- A PR's migrations are consecutive numbers, the first after main's last and every open PR's. Never skip over another PR's number. The gate's fast checks say the number to take next and warn of a clash (`scripts/migration-order.mjs`).
- A PR with a migration carries the `migration` label: `gh pr create --label migration`, or `gh pr edit <number> --add-label migration`.

## The storyboard

`tests/storyboard/` is one Playwright suite that drives every flow on fixture data. A spec file is a section, a test is a flow, and each `await frame(page, "caption")` is a frame: a caption and, in the review, a screenshot. `docs/storyboard.md`, "The storyboard", says how it works and has the rules for writing a flow.

```bash
npm run storyboard                # the review: the flows a change can reach, pictured beside main's frames, then its page opened (--no-open leaves it closed)
npm run storyboard -- --plan      # which flows a review would run, and why, running none
npm run storyboard:changed        # the latest run's changed frames, and every frame of each flow main is missing, with their PNGs
npm run test:storyboard           # every flow, without pictures
```

- Every new interactive behaviour goes in a flow, existing or new, with a frame after each thing a person would see. A PR without it isn't done. A flow is told in words anyone who has used the site would follow (`docs/storyboard.md`, "How a flow is told"), and stays small ("Rules for flows", in the same doc).
- A new spec file or route handler needs a line in `docs/storyboard.md`, "What the storyboard covers".
- Before saying a change is done, run the review and look at every changed frame on both viewports. List them with `npm run storyboard:changed` and open each one's PNGs with the Read tool, rather than reading `storyboard.json` with a script of your own. Say in the commit or PR what changed.
- An icon, badge or number put beside words: look at its frame zoomed in, its middle level with the words', before saying it's done (`docs/style-guide.md`, "Lining something up with words"). The review never fails on a difference, so it proves nothing until you've looked.
- Finish on a review run after your last change, so the latest run is one a person can open and check too. Say which run it is by its page, not its folder: `test-results/storyboard/runs/<when>/index.html`, after `tmp/worktrees/<branch>/` in a worktree.
- The review pictures only the flows that the files your branch changes from main can reach, and those new to the suite (`docs/storyboard.md`, "Which flows a review runs"). Neither the review nor CI on a pull request checks the flows a change doesn't reach, so when it might break some, run `npm run test:storyboard` too.
- Watch a review's output as it runs. Once several flows fail on the same thing, stop the run and fix that, as each takes 15 seconds to fail (`docs/testing.md`, "Long runs in the background").
- When a review pictures flows a change can't reach, or says it couldn't place a file, `scripts/storyboard-reach.mjs` has it wrong. Fix it on your branch at once, with a test, rather than logging it in `investments/`. `npm run reach -- --branch` says which changed file reaches the most. When the reach is real, through imports, but far wider than the change, split the module that pulls in too much, so the next change reaches less.
- A flaky flow, or a frame that differs between two runs of the same build, is fixed, never retried, skipped or masked. Any flaky test, Vitest or Playwright, is fixed at once, in whatever branch finds it, even when the branch has nothing to do with it (`docs/testing.md`, "Rules for new code").

## Screenshots

To see a page or a step of a flow, use the storyboard, not a script of your own, as any flow can get you logged in, partway through a form or past a bounce. Pick a section (spec file) and a flow (`-g`, a regex on the test's title; `public-pages` titles each test with its route):

```bash
npm run storyboard -- --no-main --no-open --paths public-pages -g '/donate$'   # one page, both viewports
npm run storyboard -- --no-main --no-open --paths --phone campaigns -g ZZ99ZZ   # a flow, every frame, on the phone
npm run storyboard -- --no-main --no-open --paths gallery -g 'gallery: ui$'    # the UI kit's components
```

`--no-main` pictures the branch alone, and `--paths` prints each frame's caption and PNG path, to open with the Read tool. A narrow run like these carries the rest of the latest review rather than clearing it. If no flow reaches what you need, add a `frame()` to one, or add a flow.

The component gallery (`/gallery`, fixture builds only) has an example of every component. A new component gets one, and you look at it there before saying it's done (`docs/testing.md`, "The component gallery"). Check the gallery before writing a component or CSS, too: what you need may exist, or need only a variant. Something that looks like what's already on the site uses its code, never a copy of its CSS. A copy you find, however small, is made one shared component on your branch (`docs/style-guide.md`, "One look, one piece of code").

## Every change needs 100% test coverage

**Every file must stay at 100% coverage: branches, statements, functions and lines.** Branches matter most: every `? :`, `??`, `||`, `&&` and `if` needs a test for each way it can go. CI fails otherwise, and coverage-ignore comments are banned.

Write the tests along with the code, not afterwards. While writing them, `npm run test:changed` runs the tests for the files you changed and lists what in those files isn't covered. Before you say a change is done, run `npm test`, through the gate (`npm run gate -- --only test`), as a plain `vitest run` doesn't check coverage (`docs/testing.md`, "Coverage").

## Never write final copy

People write the words visitors and recipients read: page text, letters, emails, form labels and messages. When code needs copy that doesn't exist yet, write a placeholder: a draft in plain English that starts with ⁂, e.g. "⁂ Import the calendar now", so a person can see what the words must say and it can't be mistaken for the real thing.

A placeholder is still a draft someone reads, so it follows the style guide ("Interface text"): plain sentences, without a colon that sets something up and then delivers it ("sends its own emails: mainly Critical Alerts"), which reads as machine-written.

`npm run placeholders` fails while ⁂ appears anywhere in the repo outside this file, and names each line. CI and the gate run it, so placeholders can't be merged by accident. Netlify's build doesn't, so a branch with placeholders still gets a deploy preview, and the gate's other rows still say whether its tests and coverage pass.

After every storyboard review of a branch with placeholders, run `npm run copy` and give the person you're working with the page it writes, `test-results/copy.html`, which shows the copy waiting for approval (`docs/storyboard.md`, "The copy to approve").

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

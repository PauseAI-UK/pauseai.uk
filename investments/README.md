# Investments

This folder holds technical investment, the work that would make the site easier to change, safer to run, or quicker to work on. Each file here is one piece of it. It isn't a list of features or bugs: for work on what the site does for people, including a bug in it, tell the person you're working with instead. The items come in five kinds:

- **Architecture:** refactors that change how a whole area is built, so that a kind of change that touches ten files touches one. Examples: row types made from the schema, notifications in a feature of their own. The large ones are done a step at a time.
- **Operations:** what keeps the live site working and tells us when it isn't. Examples: error reporting, alerts when a job stops, checks that stop a bad deploy.
- **Small fixes:** a wrong type, a list kept by hand, a helper that's missing. Each is easiest done in passing by whoever is working nearby.
- **Tools:** what agents keep rebuilding for themselves, such as a script written in `tmp/` in session after session.
- **Ways of working:** changes to how we work, such as who reviews a PR and when.

## Logging a hit

When one of these costs you time, add a line under "Hits" in its file, saying when, what happened and, if you know, how long it cost:

```markdown
- 2026-11-12: wrote a script in tmp/ to run the gate in parallel, ~10 min
- Week of 2026-11-09 (x6): sessions set TEST_DATABASE_URL by hand
```

`(x6)` counts as six hits, for a line that sums up many. If no file fits, start one from the template at the end.

Log a hit when you:

- write a script in `tmp/` that you'd want again
- make the same edit in three or more places for one change
- meet a flaky test (and fix it, as `docs/testing.md` says)
- wait more than five minutes for a check
- find a bug that the design made easy to write
- have to ask the person you're working with something the docs should have said
- work around a tool, check or rule

The repo is public. A hit names no one and quotes no data, and says nothing about how you used production services or the database.

## Keeping a file true

A file says only what's still wrong. Whenever your work fixes part of an item, or finds its cause, rewrite the file in the same PR, without being asked:

- Problem and Fix say how things stand: what's left to do, not what was done.
- Hits for what's fixed come out. Hits are how the next item is picked, so a fixed one left in ranks its file too high.
- The title and the file's name change if what's left is something else.

Don't add a hit saying you fixed something, as that's in the commit. If nothing is left to do, the item is finished, so delete its file.

## Picking the next one

`npm run investments` lists every item, most hits first, with its size and kind. It writes the same list to `investments/ranked.txt`, which isn't committed, and ends by naming that file. Each line starts with the item's file name, so an editor can open it (`gf` in Vim). The Git hooks write it again after each checkout or merge (`docs/development.md`). No list is kept by hand, as the files are the list.

Hits are a guide, not the answer, as each kind collects them differently:

- A missing tool is hit in every session, so tools pile up hits fast.
- An architecture item is hit once per feature that runs into it, and each of those hits can cost hours.
- An operations item gets no hits until the day something goes wrong unseen.

So weigh hits against size. Weigh an architecture item by the changes it would make easy, and an operations item by how bad the failure it prevents would be.

Once a month, add the month's hits and choose what's next.

`npm run friction-sweep` gives some of those hits. It reads Claude Code's session logs on the machine it runs on and counts, for each week, the sessions that did any of these by hand:

- set `TEST_DATABASE_URL`
- ran the gate's checks
- set up a worktree
- killed a server
- read `storyboard.json` with a script
- edited with `sed -i` or inline Python

It also counts the sessions with the Bash-first experiment on, and the rebase conflicts in each file (`scripts/README.md`). It writes only counts and the paths of files in the repo, to `tmp/friction-sweep.txt`. Add each week's count as a hit to the item it bears on, such as "Week of 2026-11-09 (x6): sessions set TEST_DATABASE_URL by hand".

About one PR in five should be one of these, each in its own PR. The PR that finishes an item deletes its file. An architecture item done in steps keeps its file until the last step, and its Fix says what's left.

## Template

```markdown
# Title

Size: S, M or L. Kind: architecture, operations, small fix, tools or ways of working.

## Problem

What's wrong, where, and the facts that show it.

## Fix

What to change, and in what order if it takes several steps.

## Hits

None yet.
```

S is under a day, M a few days, L a week or more.

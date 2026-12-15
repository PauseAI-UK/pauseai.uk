# The code structure doc is five documents in one

Size: S. Kind: small fix.

## Problem

`docs/code-structure.md` is more than ten thousand words, too long for an agent to read in one call. `AGENTS.md` sends an agent to it before particular kinds of work, such as "read it before writing a `catch`", and the agent gets the whole file to find one section. Its parts have different readers:

- **The layout:** the parts of the app, the feature folders, where things go, where the words go and where code runs. Everyone reads this once.
- **The rules:** imports, pages, components, errors, server code, organisations, naming and kinds of a thing. Each is read by whoever is about to write that kind of code, and "Errors" and "Organisations" are the longest.
- **The database:** SQL, each organisation's rows and how fast a query has to be. Read by whoever writes a query or a migration.
- **Styling**, which is the style guide's subject (`docs/style-guide.md`).
- **The weekly briefing's procedure and the march sign-up**, which only someone adding a briefing or working on a march needs.

## Fix

Split it into four files and move one section:

- `docs/code-structure.md` keeps the layout.
- `docs/code-rules.md` takes the rules, and "Comments" with them.
- `docs/database.md` takes "SQL" and its two subsections.
- `docs/briefings-and-marches.md` takes "Parts with rules of their own".
- "Styling" moves into `docs/style-guide.md`.

`AGENTS.md` and `README.md` then name the file each rule's detail is in. About 25 code files cite the doc by a heading, mostly "Errors" and "How fast a query has to be", and each citation's file name changes with it. `tests/checks/doc-references.test.ts` fails on any that is missed. As it edits comments in many files, it goes in when no large refactor is open on them.

## Hits

- 2026-12-15: an agent told to read the doc first had to read it in two calls, as it was over the size one call returns

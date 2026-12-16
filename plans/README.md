# Plans

A plan for a substantial change goes here while the work is in progress. Plans are temporary. The PR that finishes a plan's work deletes it.

So nothing points at a plan. Code, comments, docs and tests don't reference anything in `plans/`. What a plan decided that still matters goes into the code's own comments or into `docs/`, written as how things are, not as the plan or the change that got there.

A plan is written for the person who has to say yes to it, in plain full sentences. It says what a person would notice on the pages before the change and after it, defines each term where it first uses it, and gives a small example where one helps. A change that adds a table, or changes what tables hold or how they relate, gets a plan before its migration is written (AGENTS.md, "A new data structure gets a plan first", which lists what such a plan says).

A plan for a change that touches personal data (a new field about a
person, a new source, a new processor, a new use) says what it does to
`docs/data-protection.md`, to the privacy policy and to erasure before
anything is built (`docs/code-rules.md`, "Personal data changes the
privacy record").

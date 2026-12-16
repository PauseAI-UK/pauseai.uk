# Copy split into pieces for a link or bold

Size: M. Kind: architecture.

## Problem

A sentence with a link, or a word in bold, is kept in a copy file as pieces around it: `before`, `link`, `after` (the Keys page's "On Luma, open your calendars, …", its "Used by" lines), or a bold "Why:" written apart from what follows (the contact preferences page's whys). Whoever edits the words sees fragments, not the sentence, a change of order means a change of code, and each split needs its own few lines to put the pieces back together. There are about 20 such splits, in `lib/politicians/copy.ts`, `lib/jobs/copy.ts`, `app/(staff)/staff/_components/keys/copy.ts` and `app/(staff)/staff/_components/email/copy.ts`, and more as a `before`/`after` pair under other names.

`components/ui/Marked.tsx` shows a whole sentence with its marks: `**bold**`, and backticks for what to type (`docs/code-structure.md`, "Where the words go"). It has no mark for a link.

## Fix

1. Give `Marked` a link: `[your calendars](luma-calendars)`, the part in round brackets a name the caller maps to an address, so no address is written into the words.
2. Rewrite each split sentence as one string with its marks, and its component to show it with `Marked`, a copy file at a time.

## Hits

- 2026-12-16: the Keys page's help steps needed bold for another site's labels, and the only way was to split each step into pieces; wrote `Marked` instead

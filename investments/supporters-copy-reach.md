# A change to the supporters feature's words or types reaches most flows

Size: S. Kind: architecture.

## Problem

A line added to the supporters feature's copy, or a field added to one of its types, reaches most of the storyboard, though only the supporter's page shows it. `lib/supporters/copy.ts` and `lib/supporters/supporters.ts` are imported by most staff pages, through the sidebar, the supporters list's filters and the broadcast conditions, so each reaches over half the flows.

## Fix

Run `npm run reach -- --branch` on a change to each, and follow the imports that pull them into pages that show no supporter. Split each by what imports it: the words and types of a supporter's own page in modules of their own, which only that page and its server code import.

## Hits

- 2026-12-02: one placeholder line in `lib/supporters/copy.ts` and one optional field on `SupporterActivity` in `lib/supporters/supporters.ts` reached 567 of 850 flows (273 and 260 of 424 by themselves), for a change only a supporter's history shows
- 2026-12-03: a new form's name and phrases in `lib/supporters/forms.ts`, with the copy beside them, reached all 874 flows, for a branch whose pages are a conference's; each full review took about ten minutes, and it ran twice
- 2026-12-03: one label in `lib/supporters/copy.ts` and one field on `SupporterContact` in `lib/supporters/supporters.ts` reached 284 and 270 of 437 flows, for a row on a supporter's page; with the Luma fixture's guests (254), the branch's review pictured all 874

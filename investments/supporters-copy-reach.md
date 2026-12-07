# A change to the supporters feature's words reaches most flows

Size: S. Kind: architecture.

## Problem

`lib/supporters/copy.ts` holds every word of the supporters feature, so a line added for a supporter's own page reaches about 270 of 445 desktop flows. Most come in through code that uses supporters for real: the Luma and CiviCRM imports, broadcasts' audiences and the supporters' own pages. Some don't show a supporter at all, and reach the words only through a part of them: the events list (`EventsTable.tsx`), the audit log's details (`AuditDetail.tsx`), the dashboard's counts (`lib/dashboard/supporters.server.ts`, through `lib/supporters/records.server.ts`) and the jobs page (through the Luma import's `lib/supporters/email-settings.server.ts`).

## Fix

Split `lib/supporters/copy.ts` by what reads it: the words those four use in a module of their own, and the rest, a supporter's own page's, where only that page and its server code import them. `npm run reach -- --doors lib/supporters/copy.ts` and `--path <page> lib/supporters/copy.ts` show each way in.

## Hits

- 2026-12-07: a saved-filter registry made every list's page import the supporters feature; split into a definition per list, which took `supporters.ts` from 277 flows to 226, ~1 hour

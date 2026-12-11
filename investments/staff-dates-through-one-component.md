# Dates on the staff pages through one component

Size: M. Kind: architecture.

## Problem

A date or a time on the staff pages is written in the organisation's time zone and its country's way (`lib/staff-time.ts`). The formatters are plain functions, called from several hundred places: components, copy files, emails and downloads. Each call now hands in the organisation, so every component that shows a date takes an `organisation` prop, or asks `useOrganisation()`, only to pass it on. A page's column list that formats a date became a function of the organisation for the same reason.

So a change to how a date is shown, such as the plan's time shown in the viewer's own zone on hover (`plans/organisations.md`, "Later"), means the same edit in each of those places again.

## Fix

Show every date and time on the staff pages with one component, `When` (`app/(staff)/staff/_components/ui/When.tsx`), which finds the organisation itself: from `useOrganisation()` in the browser, and on the server from the request. The components above it then need no `organisation` prop for dates. The plain functions stay for what isn't a page: emails, downloads and words built in `lib/`.

## Hits

- 2026-12-10: making dates the organisation's meant adding an `organisation` argument or prop in about 340 files
- 2026-12-11: writing a phone number the organisation's country's way meant handing the organisation, or its country, through about 15 more components and helpers, as dates were

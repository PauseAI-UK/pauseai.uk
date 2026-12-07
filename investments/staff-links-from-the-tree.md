# Staff pages' addresses are written out by hand

Size: M. Kind: architecture.

## Problem

Every link to a staff page, every `redirect()` and `refreshStaff()` path, and every test that opens one writes its address as a string, such as `` `/staff/supporters/campaigns/${slug}` ``. `lib/staff-sections.ts` holds each part's address, but only the sidebar and the breadcrumbs read it. So moving a page means finding its address in hundreds of files, in four spellings: plain, inside a template, URL-encoded in a `back=` or `next=` link, and escaped in a test's regular expression. A database view (`supporter_activity_form`) builds two of them in SQL too.

## Fix

A helper per page that takes what the page needs and gives its address, built from its part's `href` (`partOf("supporters/campaigns").href`), used by links, redirects and tests alike. A check, like `tests/checks/staff-auth.test.ts`, then fails on a string literal that starts `/staff/` outside the helpers. Start with the pages most linked to: a supporter's, a politician's, a campaign's, a mailing's.

## Hits

- 2026-12-07: moving every staff page into the tree meant rewriting addresses in about 350 files, with scripts in tmp/ for the plain, encoded and escaped spellings, and a migration for the view's, ~2 hours

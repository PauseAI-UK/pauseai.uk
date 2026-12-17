# Where no organisation is given, the default stands in

Size: M. Kind: architecture.

## Problem

Two places take PauseAI UK when they aren't told the organisation, where the server's code throws (`currentOrganisation()`):

- A component in the browser that asks `useOrganisation()` outside a provider gets PauseAI UK (`components/layout/Organisation.tsx`). The staff pages all have the provider, and the public pages have none, so a component there that asks would be PauseAI UK's at any organisation's address.
- Every table's `org_id` defaults to 1 when the session hasn't said whose it is (`COALESCE(NULLIF(current_setting('app.org', true), ''), '1')`). The site's queries always say, so only a write from outside them, such as a migration or a query by hand, takes it.

Neither gives a wrong answer today. Each is how the next one is made without anyone seeing.

## Fix

Have `useOrganisation()` throw outside a provider, with the gallery and the browser tests' setup giving one. Take the fallback out of the `org_id` defaults in one migration, so a write that doesn't say whose it is is refused.

## Hits

- 2026-12-17: found while taking the same fallback out of the links in emails, which had sent Safe AI Alliance US's to PauseAI UK's address

# Each test writes a service's answer out by hand

Size: S. Kind: tools.

## Problem

A test that stands in for an outside service writes the answer itself, with the few fields it's about, but the service's shape needs every field the site reads. So a new required field means completing the answer in each test that has one. Luma's events, guests and event pages, Wikidata's people and Postmark's inbound emails have a helper that fills in the rest (`docs/testing.md`, "Mocking"). Gmail, WhatsApp, CiviCRM, Postmark's own API, postcodes.io and the rest have none, or one inside a single test file.

A test whose answer is refused, and that would pass for the wrong reason, fails (`tests/refused-answers.ts`), so this costs time rather than hiding anything.

## Fix

Give a service a helper like Luma's when a field is next added to its shape: one whole answer, with what the test says laid over it.

## Hits

- 2026-12-23: completed services' answers by hand in about 40 test files when each answer got a shape

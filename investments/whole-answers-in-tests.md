# Each test writes a service's answer out by hand

Size: S. Kind: tools.

## Problem

A test that stands in for an outside service writes the answer itself, with the few fields it's about. The service's shape needs every field the site reads, so a new required field means completing the answer in each test that has one. Luma's calendar events and guests, and Postmark's inbound emails, have a helper that fills in the rest (`lib/server/fixtures/luma-shapes.ts`, `tests/postmark-webhooks.ts`). Other services, and Luma's public event page, have none.

An answer that's missing a field can also pass its test for the wrong reason: a test that expects nothing back gets it because the whole answer was refused, whatever the test is about.

## Fix

Give each service whose answers tests write out a helper like Luma's, one whole answer with what the test says laid over it, typed by the service's shape so a new field is a type error in the helper alone. Then have a test that logs a shape's refusal fail unless it says it expects one.

## Hits

- 2026-12-23: completed services' answers by hand in about 40 test files when each answer got a shape
- 2026-12-23: three tests passed only because their answer was refused whole, found by reading a CI log

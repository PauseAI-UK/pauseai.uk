# Fixtures checked against the real services

Size: M. Kind: operations.

## Problem

Luma, CiviCRM, Parliament, Postmark, Gmail, Stripe, WhatsApp and the other outside services are faked in fixture builds (`lib/server/fixtures/fakes/`), from canned responses in `lib/server/fixtures/`. Nothing checks those fixtures against the live APIs, so if a service changes its format every test still passes, and production breaks.

## Fix

A scheduled GitHub Action, not part of the gate, that calls each service's read-only endpoints through `lib/server/outside-services/` and checks the responses' shape against the fixtures' types. The repo is public, so it prints only pass or fail, never a response.

## Hits

- 2026-12-18: the Keys page's check of Luma's webhook was written against the fake, which listed a webhook added by hand. Luma's API lists only those made through it, so the check could never pass on the live site, ~1 hour to find

# A change to one organisation's entry reaches every flow

Size: L. Kind: architecture.

## Problem

`lib/organisations.ts` holds every organisation's entry, and every request works out its organisation from it, through the proxy, so a change to any entry reaches every flow. Giving Safe AI Alliance US one more part of the staff pages, which only its own pages show, runs all of PauseAI UK's flows too, on both viewports. Splitting the file alone doesn't help, as whatever finds a request's organisation would import every part.

A special case in the reach map, comparing the entries' text before and after a change, was tried (#738) and closed: the architecture should keep one organisation's settings from reaching another's code, rather than the reach map working round it.

## Fix

Give each organisation a module of its own, `lib/organisations/<slug>.ts`, holding its settings (its parts, consent, events, email, staff title, accent and place words), and keep in `lib/organisations.ts` only what every request needs to find its organisation: its ID, slug, name and hosts. `currentOrganisation()` loads the request's organisation's module and hands its settings on, so nothing imports every module; code that needs every organisation's settings loads each explicitly. A flow then records which organisations it ran as, and a change to `lib/organisations/<slug>.ts` reaches the flows that ran as that organisation.

It changes how organisations are held, so it needs a plan first (AGENTS.md, "A new data structure gets a plan first"), counting the code that reads an organisation's settings.

## Hits

- 2026-12-14: phase 5 of the organisations plan added `supporters/import-sign-ups` to Safe AI Alliance US's parts, and the review planned all 956 flows rather than the few dozen that reach Import sign-ups
- 2026-12-15: giving Safe AI Alliance US the Audit log and Errors planned all 962 flows, ~19 min for each review
- Week of 2026-12-10 (x7): seven merged PRs changed `lib/organisations.ts`, each rerunning every flow, about 80 minutes of review between them

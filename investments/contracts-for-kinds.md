# A set of kinds is handled by scattered branches, not one contract

Size: L, in parts that each stand alone. Kind: architecture.

## Problem

The site has many fixed sets of kinds: countries, senders of email and texts, parliaments, scheduled jobs, public forms, webhooks. Where a set has one contract that every member fills in, adding a member makes the compiler list what's missing (`docs/code-structure.md`, "Kinds of a thing"). The countries have one (`COUNTRIES` in `lib/organisations.ts`), and so do each country's postal codes (`lib/postal-codes.ts`), the scheduled jobs (`JOBS` in `lib/import-runs.ts`), the parliaments and their houses (`lib/politician-houses.ts`, `lib/politicians/bodies.ts`), a webhook's route (`lib/server/webhook-route.server.ts`), the public sign-up forms (`SignupForm` in `lib/events/signup-form.server.ts`), the marches (`MARCHES` in `lib/marches.ts`), each conference's code (`CONFERENCE_CODE` in `lib/conferences/conference-code.ts`), the providers that send a mailing or broadcast (`PROVIDERS` in `lib/providers.ts`, `COPY_PROVIDERS` in `lib/broadcasts/providers.server.ts`), the kinds of campaign (`CAMPAIGN_KINDS` in `lib/campaign-kinds.ts`), the kinds of ask (`ASK_KINDS` in `lib/asks/asks.ts`), the dashboard's tiles (`TILES` in `lib/dashboard/dashboard.ts`), the opt-out lists (`OPT_OUT_LISTS` in `lib/supporters/opt-out-lists.ts`), where a country's places are found (`PLACE_SOURCES` in `lib/organisations.ts`), a binding to an outside service (`OutsideBinding` in `lib/server/outside-services/outside-binding.server.ts`), what became of a send (`UnsentEmail` in `lib/email/email.server.ts`) and the tables erasure reaches (`lib/erasure/personal-tables.ts`). Where it has none, the members are told apart by branches spread over many files, and the bugs gather there. An audit of main on 15 December 2026, by reading and with nothing run, found them in three shapes:

- **A two-way branch with a third member.** `channel === "text" ? whyWhatsAppLimit : whyGmailLimit` gives a broadcast sent by Postmark Gmail's sentence. Oxlint checks a `switch` for every case, and never sees a ternary.
- **An optional field, a `Partial` or a `default`.** A word table cast to `Record<string, string>` draws a new status as "undefined". Each compiles because leaving a member out is allowed.
- **One list written in several places.** A filter's values are in the filter bar, the parser and the check of a saved filter.

Each finding below is marked by how sure it is. Confirmed means the lines were read by the person writing this. Reported means a sweep read the path and part of it was checked. Suspected means it depends on live data or an outside service. Each needs a test that fails before it is fixed.

## Fix

Give each set one contract. Each part has a name, REFACTOR followed by its number, in the order to do them, which ranks them by the harm of what each would flush out, how soon a new member is due, and the work. A part comes out of this file when its pull request merges, and the others keep their names. The form depends on the set:

- **An abstract class** where each member is behaviour, in a module that is pure or runs only on the server, as `PostalCodes` is. A base-class method that quietly does nothing is the same fault as a `default:` branch, so a member with nothing to give overrides it to say so.
- **A table of entries of one type**, `satisfies Record<Kind, Entry>`, where each member is data, or where client components and `next.config.ts` read the facts. A kind with both server-only behaviour and facts the browser reads has two tables keyed by the same union, as `NOTIFICATION_KINDS` and `OPEN_KINDS` are.

Three rules hold every one of them, each by a check:

- Nothing in a contract is optional: no `?`, `Partial`, cast or `default`. A member with no answer writes `null`.
- No code outside a kind's module compares a kind, as `tests/checks/organisations.test.ts` holds for organisations.
- A list of the members that SQL also holds is compared with the code's, as `netlify/database/check-constraints.test.ts` does for CHECK lists.

### REFACTOR007. Word tables that are cast, and lists kept only in SQL

This backs every part above, and is done last or a feature at a time, as it edits every feature's words.

- About 90 word tables are cast with `as Record<string, …>`, which doesn't ask for every key. `satisfies Record<Kind, string>` does. Confirmed: a new status, skip reason or house draws as "undefined" or as nothing.
- About 45 tables are a `Partial<Record<…>>`. Each is made whole with a written `null`, or keeps its `Partial` with the reason beside it.
- Some lists of values exist only in SQL, named in `UNLISTED` in `netlify/database/check-constraints.test.ts`.
- Each kind gets its check that fails on comparing it outside its module.

## Loose ends that matter

- **A bulk upload brings back an erased email.** An upload holds back a number that was erased (`whatsapp_erased`), and an email with a stop of all bulk email, but nothing holds back an email that was erased without one, so it's added and emailed again. A paper form someone fills in again brings them back on purpose.

## Hits

- 2026-12-15: an audit found 26 bugs and 4 waiting to happen in code where a set of kinds has no contract, and doing five of its parts found about 20 more

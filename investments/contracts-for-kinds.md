# A set of kinds is handled by scattered branches, not one contract

Size: L, in parts that each stand alone. Kind: architecture.

## Problem

The site has many fixed sets of kinds: countries, senders of email and texts, parliaments, scheduled jobs, public forms, webhooks. Where a set has one contract that every member fills in, adding a member makes the compiler list what's missing (`docs/code-structure.md`, "Kinds of a thing"). The countries have one (`COUNTRIES` in `lib/organisations.ts`), and so do each country's postal codes (`lib/postal-codes.ts`), the scheduled jobs (`JOBS` in `lib/import-runs.ts`), the parliaments and their houses (`lib/politician-houses.ts`, `lib/politicians/bodies.ts`), a webhook's route (`lib/server/webhook-route.server.ts`), the public sign-up forms (`SignupForm` in `lib/events/signup-form.server.ts`), the marches (`MARCHES` in `lib/marches.ts`), each conference's code (`CONFERENCE_CODE` in `lib/conferences/conference-code.ts`), the kinds of campaign (`CAMPAIGN_KINDS` in `lib/campaign-kinds.ts`), the kinds of ask (`ASK_KINDS` in `lib/asks/asks.ts`), the dashboard's tiles (`TILES` in `lib/dashboard/dashboard.ts`), the opt-out lists (`OPT_OUT_LISTS` in `lib/supporters/opt-out-lists.ts`), where a country's places are found (`PLACE_SOURCES` in `lib/organisations.ts`), a binding to an outside service (`OutsideBinding` in `lib/server/outside-services/outside-binding.server.ts`), what became of a send (`UnsentEmail` in `lib/email/email.server.ts`) and the tables erasure reaches (`lib/erasure/personal-tables.ts`). Where it has none, the members are told apart by branches spread over many files, and the bugs gather there. An audit of main on 15 December 2026, by reading and with nothing run, found them in three shapes:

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

### What a second organisation's broadcasts need first

AI Treaty Now is due to send broadcasts by email, through a Postmark server and a sender of its own, with its own topics and its own rule for who may be emailed (phase 6 of `plans/organisations.md`). One part stands in the way of that, with the plan phase 6 needs for the topics and the rules for a yes, which are each organisation's own once they're in one place:

- **REFACTOR003**, or its first step: one stored sender, each sender's facts in a table, and which senders an organisation has. The sender is where an organisation's Postmark server, its From address and its postal address belong, and the writer has to hide texts from an organisation with no text provider.

Two of the loose ends at the end bear on it too: Postmark's webhook has to say whose call it is once there are two Postmark servers, which is one line in its spec's `verify`, and an erased person who comes back in a later bulk upload would be emailed again.

### REFACTOR003. Senders: Postmark, Gmail, WhatsApp, and then SMS

Who sends a broadcast is split over two columns, `channel` and `send_by`, and worked out again by a ternary at about 70 places in `lib/broadcasts/` and its components. `MailingChannel` (`lib/letters/channels.server.ts`) has four members, all email, and two of its five methods are never called. WhatsApp implements none of it. SMS is planned as a second text provider, for a second organisation, and every branch that reads "not email, so WhatsApp" will be wrong for it with no compile error. The fix is one stored sender, a pure table of each sender's facts (its channel, name, words for a limit, receipts, where its blocks are kept), and a server table of what each does (ready, daily limit, pace, send, lift a block, apply a refusal).

- **Confirmed.** A broadcast sent by Postmark that gives up tells staff "Gmail rate limits what we can send".
- **Confirmed.** A WhatsApp outage is reported as "An email of type 'broadcast' couldn't be sent".
- **Confirmed.** The audit log says Postmark blocked an address whose bounce was read from a staff member's Gmail, and unblocking it asks Postmark to lift a suppression it never had.
- **Reported.** A copy sent by Gmail that gets a delay notice ends as "Error: soft bounce" even if it arrived, as nothing marks a Gmail copy delivered.
- Reported: a Gmail account disconnected part-way through a broadcast shows it sending with no reason, and a WhatsApp refusal is handled once at the send and once by the webhook, differently.

### REFACTOR007. Word tables that are cast, and lists kept only in SQL

This backs every part above, and is done last or a feature at a time, as it edits every feature's words.

- About 90 word tables are cast with `as Record<string, …>`, which doesn't ask for every key. `satisfies Record<Kind, string>` does. Confirmed: a new status, skip reason or house draws as "undefined" or as nothing.
- About 45 tables are a `Partial<Record<…>>`. Each is made whole with a written `null`, or keeps its `Partial` with the reason beside it.
- Some lists of values exist only in SQL, named in `UNLISTED` in `netlify/database/check-constraints.test.ts`.
- Each kind gets its check that fails on comparing it outside its module.

## Loose ends that matter

Each of these is in a set that has its contract, and was left because it needs a migration, new words or a decision. Smaller ones, of tidiness alone, are in the pull requests that found them.

- **An erased person comes back** if a later bulk or paper upload has them, as erased emails aren't kept as erased numbers are (`whatsapp_erased`).
- **Someone with no supporter can't be erased** from the staff pages: a person in the waiting room who was never let in, a sender of unmatched mail, an address with only preference links or opt-outs.
- **A wish to stop every text is kept three ways.** WhatsApp's own stop and Stop everything write one stop of every text, which beats any later yes. Staff choosing "Every text" for a reply write a stop of each topic texts go by today, which a later form tick outranks and a new topic misses.
- **A supporter's History misses stops by a number** unless they're linked by that number, as `supporter_activity` joins opt-outs on the linked address and has no way, so staff can't see that someone stopped texts or calls.
- **A second organisation's bounces wouldn't be found**, as Postmark's and WhatsApp's webhooks take the organisation from the address they came to. Phase 6 needs this, as one line in each spec's `verify`.
- **An uncertain letter has no way out.** A letter, copy or relay whose send was cut off has no button to mark it sent or send it again, and nothing clears "Unsure if your answer sent" once staff have checked.
- **A monthly job can fail for months unseen**, as its health check goes bad only after three failures running.

## Hits

- 2026-12-15: an audit found 26 bugs and 4 waiting to happen in code where a set of kinds has no contract, and doing five of its parts found about 20 more

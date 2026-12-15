# A set of kinds is handled by scattered branches, not one contract

Size: L, in twelve parts that each stand alone. Kind: architecture.

## Problem

The site has many fixed sets of kinds: countries, senders of email and texts, parliaments, scheduled jobs, public forms, webhooks. Where a set has one contract that every member fills in, adding a member makes the compiler list what's missing, as `COUNTRIES` (`lib/organisations.ts`), each country's postal codes (`lib/postal-codes.ts`), `PURPOSES` (`lib/email/purposes.ts`) and `NOTIFICATION_KINDS` (`lib/email/notification-kinds.ts`) do. Where it has none, the members are told apart by branches spread over many files, and the bugs gather there. An audit of main on 15 December 2026, by reading and with nothing run, found them in three shapes:

- **A two-way branch with a third member.** `channel === "text" ? whyWhatsAppLimit : whyGmailLimit` gives a broadcast sent by Postmark Gmail's sentence. Oxlint checks a `switch` for every case, and never sees a ternary.
- **An optional field, a `Partial` or a `default`.** `mayHaveGone?: true` is read by one sender of nine. Each compiles because leaving it out is allowed.
- **One list written in several places.** A filter's values are in the filter bar, the parser and the check of a saved filter. The rule for an email address is written once in each parliament's parser, four ways.

Each finding below is marked by how sure it is. Confirmed means the lines were read by the person writing this. Reported means a sweep read the path and part of it was checked. Suspected means it depends on live data or an outside service. Each needs a test that fails before it is fixed.

## Fix

Give each set one contract, in the order below, which ranks them by the harm of what each would flush out, how soon a new member is due, and the work. The form depends on the set:

- **An abstract class** where each member is behaviour, in a module that is pure or runs only on the server, as `PostalCodes` is. A base-class method that quietly does nothing is the same fault as a `default:` branch, so a member with nothing to give overrides it to say so.
- **A table of entries of one type**, `satisfies Record<Kind, Entry>`, where each member is data, or where client components and `next.config.ts` read the facts. A kind with both server-only behaviour and facts the browser reads has two tables keyed by the same union, as `NOTIFICATION_KINDS` and `OPEN_KINDS` are.

Three rules hold every one of them, each by a check:

- Nothing in a contract is optional: no `?`, `Partial`, cast or `default`. A member with no answer writes `null`.
- No code outside a kind's module compares a kind, as `tests/checks/organisations.test.ts` holds for organisations.
- A list of the members that SQL also holds is compared with the code's, as `netlify/database/check-constraints.test.ts` does for CHECK lists.

A part comes out of this file when its pull request merges.

### R1. Erasure's register of every table that holds a person

**In progress**, on the branch `erasure-register`.

`eraseSupporter()` (`lib/erasure/erase.server.ts`) is one hand-ordered run of statements whose header comment is its only inventory, and "what is theirs" is worked out three ways inside it. The fix is one `theirs()` that every step reads, a register in which every table that holds a person says how its rows are found and what erasure does to them, a test that loops over the register for a supporter with both an email and a phone, and a check that fails for a table in neither the register nor a list of tables that hold no one. The statements that only delete rows by address are built from the register. The rest stay written by hand.

What it flushes out:

- **B1, confirmed.** An erased supporter who gave both an email and a phone keeps their WhatsApp waiting-room row and its chat, their "not on WhatsApp" row and their text and call choices. Their numbers are looked for in `supporter_links.matched_value`, which holds a number only when they gave no email.
- **B3, confirmed.** A reply to a broadcast outlives its sender's erasure after two supporters were merged by phone, as the merge blanks the copy's supporter and erasure finds replies only through that.
- **B20, reported.** A supporter's History never shows that they stopped texts or calls unless they gave no email, from the same join on `matched_value`. It is a view, so a migration.
- **B22, reported.** The audit log keeps a supporter's address in each "record opt-out" entry for a month after they're erased, where `docs/data-protection.md` says the log gives a supporter by ID.

### R2. What became of a send, as one union every sender answers

**In progress**, on the branch `send-outcomes`.

A send that didn't go answers `"blocked"` or `"failed"` with three optional flags beside it (`SendResult` in `lib/email/email.server.ts`), and nine senders read the result each in their own way. The fix is one discriminated union of what became of it (blocked, refused, later, may have gone, and a text's three), a handler for every member wherever a result is read, and each provider's binding saying what its own failure means.

- **B2, confirmed.** A supporter's letter to their MP can be sent twice. A send that breaks off with no answer is marked "may have gone, never send again", and only broadcasts read the mark. A letter, its copy and a relay are put back in the queue.
- **B5, confirmed.** Postmark answers "account pending approval" and "not approved to send" with HTTP 422, and the code decides by HTTP status, so each email is marked failed for good where it should wait. An unset token is treated the same way.
- **B6, confirmed.** A supporter whose letter hard-bounced is never told, if the letters inbox was at its daily limit at that moment.
- **B23, reported.** Staff can send a WhatsApp answer twice, as a network failure deletes the answer's row though WhatsApp may have taken it.

### R3. Senders: Postmark, Gmail, WhatsApp, and then SMS

After R2, as both rewrite the same files.

Who sends a broadcast is split over two columns, `channel` and `send_by`, and worked out again by a ternary at about 70 places in `lib/broadcasts/` and its components. `MailingChannel` (`lib/letters/channels.server.ts`) has four members, all email, and two of its five methods are never called. WhatsApp implements none of it. `plans/organisations.md` plans SMS as a second text provider, and every branch that reads "not email, so WhatsApp" will be wrong for it with no compile error. The fix is one stored sender, a pure table of each sender's facts (its channel, name, words for a limit, receipts, where its blocks are kept), and a server table of what each does (ready, daily limit, pace, send, lift a block, apply a refusal).

- **B10, confirmed.** A broadcast sent by Postmark that gives up tells staff "Gmail rate limits what we can send".
- **B11, confirmed.** A WhatsApp outage is reported as "An email of type 'broadcast' couldn't be sent".
- **B12, confirmed.** The audit log says Postmark blocked an address whose bounce was read from a staff member's Gmail, and unblocking it asks Postmark to lift a suppression it never had.
- **B13, reported.** A copy sent by Gmail that gets a delay notice ends as "Error: soft bounce" even if it arrived, as nothing marks a Gmail copy delivered.
- Reported: a Gmail account disconnected part-way through a broadcast shows it sending with no reason, and a WhatsApp refusal is handled once at the send and once by the webhook, differently.

### R4. Places for each country, and a filter's values said once

Each country's postal codes are a contract already (`PostalCodes` in `lib/postal-codes.ts`). Three things are left.

- **Where a place is found is a boolean.** `placesLookedUp` (`lib/organisations.ts`) is read as which lookup a run does (`lib/supporters/places.server.ts`), what the Near filter takes (`lib/supporters/records.server.ts`) and, negated, whether a town needs its state (`townsHaveRegions()`). True means postcodes.io, which is the UK's alone, so a third country can't be said. The fix is a place source for each country, a sibling of `PostalCodes`, that finds a place from what's typed and looks up what's waiting.
- **A postal code is not read by country everywhere.** The forms, a sign-up file and the Near filter go through `PostalCodes`. Luma's guests and CiviCRM's contacts are kept as typed. A UK code is kept with its spaces, where the list of codes and the views strip them. `PostalCodes.repaired()` has a default that does nothing, so a new country isn't made to say whether a spreadsheet mangles its codes.
- **A filter's values are declared three times**: what the bar offers, what the parser takes and what a saved filter may hold. The fix is a parameter of a staff list (`lib/staff-lists.ts`) that carries its values once, which all three read.

What it flushes out:

- **B4, confirmed.** At AI Treaty Now a saved supporters filter by State loses the state, as a saved filter's states are checked against the UK's four nations (`lib/supporters/filter-problems.server.ts`). The same check runs on a broadcast's stored audience.
- **B14, suspected.** A Luma registration question counts as the postal code only if its label contains "postcode" (`lib/server/outside-services/luma-guests.server.ts`), so a ZIP code may be neither sent to Luma nor kept from it, and "94103-1234" typed on Luma is never placed.
- **B15, confirmed.** AI Treaty Now's Keys page gives PauseAI UK's address as where to point Luma's webhook (`lib/keys/keys.ts`). It works, as the secret says whose call it is.
- **B19, confirmed.** AI Treaty Now's Activities filter offers Member, Wrote to MP, Paper sign-up and WhatsApp group, none of which its supporters can have, and its Events pages say "Postcode".
- The date on a dated sign-up upload is written by PauseAI UK's content helper, in en-GB and London time. No organisation outside the UK has a dated kind of upload yet.

### R5. Outside-service bindings

After R2, as both change how Postmark's and Gmail's bindings describe a failure.

What a binding does with an answer that isn't ok is left to each file in `lib/server/outside-services/`, and they differ. The services are listed three times with nothing comparing the lists: `OUTSIDE_SERVICES`, the fakes, and the hosts in Oxlint's `SERVICES`. The fix is an abstract class a binding extends, which holds its service, hosts, fake and key, throws for an answer that isn't ok unless the caller names the status it takes, and reads a body as JSON or fails as an `OutsideFailure`. An Oxlint rule that refuses `if (!res.ok) return` in a binding would catch B7 before the class exists.

- **B7, confirmed.** Five lookups a public page makes give an empty answer when the service refuses, and report nothing, though each already sits inside `orFallback` with a declared problem. A revoked Luma key empties the events pages, postcodes.io answering an error fails Email your MP, and a rotated Stripe key empties the wall of thanks.
- Reported: a page of HTML served with a 200 fails Parliament's and the devolved bodies' imports with a bare `SyntaxError`, Luma's key is read from three places, and Turnstile doesn't check its answer was ok.

### R6. Scheduled jobs

**In progress**, on the branch `job-contract`.

`JOBS` (`lib/import-runs.ts`) and the typed tables that hang off it are sound. A job's result type isn't tied to it, and whether it carries on across calls, left work over, folds its routine runs, needs a key or links to a page is decided in scattered compares. Three imports of who signed something are one shape in three files. The fix is a map from each job to its result type, a declaration with every one of those facts required, a view for each job, and one definition the three imports share.

- **B8, confirmed.** ControlAI's letter import shows "Done" in green when it can't match a signatory, where the other two report a problem.
- **B9, confirmed.** The monthly postal codes job can fail every month and its health check stays good, as "gone wrong" needs three runs and the tidy keeps a month of them.
- **B16, suspected.** A job's button on AI Treaty Now's staff pages may never run the job in production, as the background function calls back at the address it was started on and `/api/cron` isn't served there.
- **B17, confirmed.** At AI Treaty Now a notification whose email failed is never sent again, as the sweep runs only inside the sending job.
- **B18, confirmed.** The Tidying job's card links to three pages AI Treaty Now doesn't have.
- **L1, confirmed.** A third key kept for an organisation would be handed Luma's webhook secret from the environment (`lib/server/organisation-keys.server.ts`).

### R7. Public forms, marches and conferences

The kinds of sign-up upload are a contract already (`SIGNUP_KIND` in `lib/supporters/signup-csv.ts`), though the upload's server code and components still compare a kind in about twenty places. Three sets are left.

- **Public forms.** Seven forms share good pieces and no type holds the set, so each route decides its own order and what a failure does. The fix is a spec for each (its guard against spam, its check, its Luma events, how it's kept, what happens if keeping or Luma fails) and one function that owns the order.
- **Marches.** Three loose constants, each with its Luma event, form name and facts in different folders, and a date written by hand in several places. The fix is one table, with a march's sign-up null once it's over and its record null until then.
- **Conferences.** A conference is a row staff make, with code for one of them. The fix is a table of the code each has, keyed by its slug.

What it flushes out:

- **B21, confirmed.** AI Treaty Now's march form answers with an error to someone Luma has just registered and emailed, if keeping their entry fails. The UK march catches the same failure.
- **B24, confirmed.** PauseCon's public form closes silently unless the conference has exactly five events, and each day is the event at that position by start time.
- **B25, confirmed.** The "past march" page is November's whatever march it's handed, with its photo, title and film written in.
- **L3, confirmed.** A second conference's form with no "where" words would email "You ticked the box on undefined".
- Reported: the UK march tells someone it failed and the import then registers them, the spam check is wired three ways, and a conference whose slug is a site page's gets a "See public page" link to that page.
- Reported: Email your MP has no length limit or control-character check on a name that goes into a From line. The other forms share one, copied in two files.

### R8. Politician bodies and houses

**In progress**, on the branch `politician-bodies`.

The four bodies are spelled as several types, and about 25 compares of a house or body are spread over about 14 files. Each parser has its own rules. The fix is a body's definition (its houses, job, parser, profile link, photo hosts, where titles come from), a house's definition (its body, role, letters after a name, seat, address form), and a body's import steps, each with every member required.

- **B26, confirmed.** An MSP, MS or MLA who dies or retires is "left office" for good, and applying a held Parliament import skips the check for constituencies with no MP.
- Suspected: a Scottish entry with no @ passes its parser, and saving it would fail the whole Scottish import each night.
- Confirmed: an MLA with no title never gets a salutation by rule, a fifth body would compile with no profile link, and the MPs for Ynys Môn and for Montgomeryshire and Glyndŵr never get their seat's example address.
- Reported: a Lord's page with a blocked address is headed "Letters to this MP", and about eight functions strip titles each with its own list, so mail for an Archbishop isn't linked to the Lords' shared inbox.

### R9. Opt-out lists and consent reasons

An opt-out is from one of five lists and a yes or no has one of 17 reasons. Their words are tables that are cast or partial, and the topic-by-way pairs are written out several times in the consent views with nothing comparing them with `TOPIC_WAYS` (`lib/supporters/contact-permissions.ts`). The fix is a whole table for each, with `null` written where a list or reason has no words, and a check of the views.

- Confirmed: a stop of every bulk email shows in a supporter's History as "Unsubscribed from bulk", by its stored word (`lib/supporters/copy.ts`).
- Reported: "every text" is recorded three ways with different force, and the public preferences page says "you haven't asked for these" for eight reasons it has no words for.

### R10. Webhooks

**In progress**, on the branch `webhook-routes`.

Three receivers each answer the same questions their own way: whose call it is, what a body that isn't JSON gets, what an unknown event does, and what a failure does. The fix is one function a route hands its spec to, as `jobRoute()` (`lib/jobs/job-route.server.ts`) is for a job.

- **L4, suspected.** A bounce of an email another organisation sent wouldn't be found, as Postmark's webhook runs as PauseAI UK and only Luma's says whose call it is.

### R11. Campaign kinds, ask kinds and dashboard tiles

- **Campaigns** come in three kinds and nothing holds the kind, which is worked out six ways. The code's two keep their title and ask in both a row and a constant, so this wants a plan before anything stored changes.
- **Ask kinds.** `ASK_STATUSES` (`lib/asks/asks.ts`) is one good table, and about ten places go round it, such as `ask.kind === "letter" ? "signed" : "going"`.
- **Dashboard tiles.** No tile declares its part.

Confirmed: the dashboard's bar by campaign knows only the code's two, so letters in a campaign staff made count in the number and are in no segment. A tile shows if the organisation has any part of its section, whatever the person may open, so a new account sees tiles that link to pages that refuse them.

### R12. Word tables that are cast, and lists kept only in SQL

This backs every part above, and is done last or a feature at a time, as it edits every feature's words.

- 96 word tables are cast with `as Record<string, …>`, which doesn't ask for every key. `satisfies Record<Kind, string>` does. **L5, confirmed:** a new status, skip reason or house draws as "undefined" or as nothing.
- 47 tables are a `Partial<Record<…>>`. Each is made whole with a written `null`, or keeps its `Partial` with the reason beside it.
- Nine lists of values exist only in SQL, named in `UNLISTED` in `netlify/database/check-constraints.test.ts`.
- Each kind gets its check that fails on comparing it outside its module.

## Hits

- 2026-12-15: an audit found 26 bugs and 4 waiting to happen in code where a set of kinds has no contract

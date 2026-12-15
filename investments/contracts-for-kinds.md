# A set of kinds is handled by scattered branches, not one contract

Size: L, in seven parts that each stand alone. Kind: architecture.

## Problem

The site has many fixed sets of kinds: countries, senders of email and texts, parliaments, scheduled jobs, public forms, webhooks. Where a set has one contract that every member fills in, adding a member makes the compiler list what's missing (`docs/code-structure.md`, "Kinds of a thing"). The countries have one (`COUNTRIES` in `lib/organisations.ts`), and so do each country's postal codes (`lib/postal-codes.ts`), the scheduled jobs (`JOBS` in `lib/import-runs.ts`), the parliaments and their houses (`lib/politician-houses.ts`, `lib/politicians/bodies.ts`), a webhook's route (`lib/server/webhook-route.server.ts`), what became of a send (`UnsentEmail` in `lib/email/email.server.ts`) and the tables erasure reaches (`lib/erasure/personal-tables.ts`). Where it has none, the members are told apart by branches spread over many files, and the bugs gather there. An audit of main on 15 December 2026, by reading and with nothing run, found them in three shapes:

- **A two-way branch with a third member.** `channel === "text" ? whyWhatsAppLimit : whyGmailLimit` gives a broadcast sent by Postmark Gmail's sentence. Oxlint checks a `switch` for every case, and never sees a ternary.
- **An optional field, a `Partial` or a `default`.** A word table cast to `Record<string, string>` draws a new status as "undefined". Each compiles because leaving a member out is allowed.
- **One list written in several places.** A filter's values are in the filter bar, the parser and the check of a saved filter.

Each finding below is marked by how sure it is. Confirmed means the lines were read by the person writing this. Reported means a sweep read the path and part of it was checked. Suspected means it depends on live data or an outside service. Each needs a test that fails before it is fixed.

## Fix

Give each set one contract. The parts are named REFACTOR001 to REFACTOR007, in the order to do them, which ranks them by the harm of what each would flush out, how soon a new member is due, and the work. A part comes out of this file when its pull request merges, and the others keep their names. The form depends on the set:

- **An abstract class** where each member is behaviour, in a module that is pure or runs only on the server, as `PostalCodes` is. A base-class method that quietly does nothing is the same fault as a `default:` branch, so a member with nothing to give overrides it to say so.
- **A table of entries of one type**, `satisfies Record<Kind, Entry>`, where each member is data, or where client components and `next.config.ts` read the facts. A kind with both server-only behaviour and facts the browser reads has two tables keyed by the same union, as `NOTIFICATION_KINDS` and `OPEN_KINDS` are.

Three rules hold every one of them, each by a check:

- Nothing in a contract is optional: no `?`, `Partial`, cast or `default`. A member with no answer writes `null`.
- No code outside a kind's module compares a kind, as `tests/checks/organisations.test.ts` holds for organisations.
- A list of the members that SQL also holds is compared with the code's, as `netlify/database/check-constraints.test.ts` does for CHECK lists.

### What a second organisation's broadcasts need first

AI Treaty Now is due to send broadcasts by email, through a Postmark server and a sender of its own, with its own topics and its own rule for who may be emailed (phase 6 of `plans/organisations.md`). The first four parts stand in the way of that, in their order:

- **REFACTOR001**, a filter's values said once. A broadcast's audience is a stored filter of the supporters list, and one by State loses its state today, so a broadcast to one state would go to every state.
- **REFACTOR002**. The topics and the rules for a yes are PauseAI UK's, written into the consent views, the CHECKs and the word tables. They can't be made each organisation's own until they're in one place.
- **REFACTOR003**, or its first step: one stored sender, each sender's facts in a table, and which senders an organisation has. The sender is where an organisation's Postmark server, its From address and its postal address belong, and the writer has to hide texts from an organisation with no text provider.
- **REFACTOR004**, for Postmark's at least: its key read through one `key()` that is the organisation's or the environment's, and the name the site gives itself to a service made the organisation's.

Two of the loose ends at the end bear on it too: Postmark's webhook has to say whose call it is once there are two Postmark servers, which is one line in its spec's `verify`, and an erased person who comes back in a later bulk upload would be emailed again.

### REFACTOR001. Places for each country, and a filter's values said once

Each country's postal codes are a contract already (`PostalCodes` in `lib/postal-codes.ts`). Three things are left.

- **Where a place is found is a boolean.** `placesLookedUp` (`lib/organisations.ts`) is read as which lookup a run does (`lib/supporters/places.server.ts`), what the Near filter takes (`lib/supporters/records.server.ts`) and, negated, whether a town needs its state (`townsHaveRegions()`). True means postcodes.io, which is the UK's alone, so a third country can't be said. The fix is a place source for each country, a sibling of `PostalCodes`, that finds a place from what's typed and looks up what's waiting.
- **A postal code is not read by country everywhere.** The forms, a sign-up file and the Near filter go through `PostalCodes`. Luma's guests and CiviCRM's contacts are kept as typed. A UK code is kept with its spaces, where the list of codes and the views strip them. `PostalCodes.repaired()` has a default that does nothing, so a new country isn't made to say whether a spreadsheet mangles its codes.
- **A filter's values are declared three times**: what the bar offers, what the parser takes and what a saved filter may hold. The fix is a parameter of a staff list (`lib/staff-lists.ts`) that carries its values once, which all three read.

What it flushes out:

- **Confirmed.** At AI Treaty Now a saved supporters filter by State loses the state, as a saved filter's states are checked against the UK's four nations (`lib/supporters/filter-problems.server.ts`). The same check runs on a broadcast's stored audience.
- **Suspected.** A Luma registration question counts as the postal code only if its label contains "postcode" (`lib/server/outside-services/luma-guests.server.ts`), so a ZIP code may be neither sent to Luma nor kept from it, and "94103-1234" typed on Luma is never placed.
- **Confirmed.** AI Treaty Now's Keys page gives PauseAI UK's address as where to point Luma's webhook (`lib/keys/keys.ts`). It works, as the secret says whose call it is.
- **Confirmed.** AI Treaty Now's Activities filter offers Member, Wrote to MP, Paper sign-up and WhatsApp group, none of which its supporters can have, and its Events pages say "Postcode".
- The date on a dated sign-up upload is written by PauseAI UK's content helper, in en-GB and London time. No organisation outside the UK has a dated kind of upload yet.

### REFACTOR002. Opt-out lists and consent reasons

An opt-out is from one of five lists and a yes or no has one of 17 reasons. Their words are tables that are cast or partial, and the topic-by-way pairs are written out several times in the consent views with nothing comparing them with `TOPIC_WAYS` (`lib/supporters/contact-permissions.ts`). The fix is a whole table for each, with `null` written where a list or reason has no words, and a check of the views. It changes no tables. Making the topics and rules each organisation's own is phase 6's, and needs a plan.

- Confirmed: a stop of every bulk email shows in a supporter's History as "Unsubscribed from bulk", by its stored word (`lib/supporters/copy.ts`).
- Reported: "every text" is recorded three ways with different force, and the public preferences page says "you haven't asked for these" for eight reasons it has no words for.

### REFACTOR003. Senders: Postmark, Gmail, WhatsApp, and then SMS

Who sends a broadcast is split over two columns, `channel` and `send_by`, and worked out again by a ternary at about 70 places in `lib/broadcasts/` and its components. `MailingChannel` (`lib/letters/channels.server.ts`) has four members, all email, and two of its five methods are never called. WhatsApp implements none of it. SMS is planned as a second text provider, for a second organisation, and every branch that reads "not email, so WhatsApp" will be wrong for it with no compile error. The fix is one stored sender, a pure table of each sender's facts (its channel, name, words for a limit, receipts, where its blocks are kept), and a server table of what each does (ready, daily limit, pace, send, lift a block, apply a refusal). It touches the Postmark and Gmail bindings, as REFACTOR004 does, so the two are done one at a time.

- **Confirmed.** A broadcast sent by Postmark that gives up tells staff "Gmail rate limits what we can send".
- **Confirmed.** A WhatsApp outage is reported as "An email of type 'broadcast' couldn't be sent".
- **Confirmed.** The audit log says Postmark blocked an address whose bounce was read from a staff member's Gmail, and unblocking it asks Postmark to lift a suppression it never had.
- **Reported.** A copy sent by Gmail that gets a delay notice ends as "Error: soft bounce" even if it arrived, as nothing marks a Gmail copy delivered.
- Reported: a Gmail account disconnected part-way through a broadcast shows it sending with no reason, and a WhatsApp refusal is handled once at the send and once by the webhook, differently.

### REFACTOR004. Outside-service bindings

What a binding does with an answer that isn't ok is left to each file in `lib/server/outside-services/`, and they differ. The services are listed three times with nothing comparing the lists: `OUTSIDE_SERVICES`, the fakes, and the hosts in Oxlint's `SERVICES`. The fix is an abstract class a binding extends, which holds its service, hosts, fake and key, throws for an answer that isn't ok unless the caller names the status it takes, and reads a body as JSON or fails as an `OutsideFailure`. An Oxlint rule that refuses `if (!res.ok) return` in a binding would catch the first finding below before the class exists.

- **Confirmed.** Five lookups a public page makes give an empty answer when the service refuses, and report nothing, though each already sits inside `orFallback` with a declared problem. A revoked Luma key empties the events pages, postcodes.io answering an error fails Email your MP, and a rotated Stripe key empties the wall of thanks.
- Reported: a page of HTML served with a 200 fails Parliament's and the devolved bodies' imports with a bare `SyntaxError`, and Turnstile doesn't check its answer was ok.

### REFACTOR005. Public forms, marches and conferences

The kinds of sign-up upload are a contract already (`SIGNUP_KIND` in `lib/supporters/signup-csv.ts`), though the upload's server code and components still compare a kind in about twenty places. Three sets are left.

- **Public forms.** Seven forms share good pieces and no type holds the set, so each route decides its own order and what a failure does. The fix is a spec for each (its guard against spam, its check, its Luma events, how it's kept, what happens if keeping or Luma fails) and one function that owns the order.
- **Marches.** Three loose constants, each with its Luma event, form name and facts in different folders, and a date written by hand in several places. The fix is one table, with a march's sign-up null once it's over and its record null until then.
- **Conferences.** A conference is a row staff make, with code for one of them. The fix is a table of the code each has, keyed by its slug.

What it flushes out:

- **Confirmed.** AI Treaty Now's march form answers with an error to someone Luma has just registered and emailed, if keeping their entry fails. The UK march catches the same failure.
- **Confirmed.** PauseCon's public form closes silently unless the conference has exactly five events, and each day is the event at that position by start time.
- **Confirmed.** The "past march" page is November's whatever march it's handed, with its photo, title and film written in.
- **Confirmed.** A second conference's form with no "where" words would email "You ticked the box on undefined".
- Reported: the UK march tells someone it failed and the import then registers them, the spam check is wired three ways, and a conference whose slug is a site page's gets a "See public page" link to that page.
- Reported: Email your MP has no length limit or control-character check on a name that goes into a From line. The other forms share one, copied in two files.

### REFACTOR006. Campaign kinds, ask kinds and dashboard tiles

- **Campaigns** come in three kinds and nothing holds the kind, which is worked out six ways. The code's two keep their title and ask in both a row and a constant, so this wants a plan before anything stored changes.
- **Ask kinds.** `ASK_STATUSES` (`lib/asks/asks.ts`) is one good table, and about ten places go round it, such as `ask.kind === "letter" ? "signed" : "going"`.
- **Dashboard tiles.** No tile declares its part.

Confirmed: the dashboard's bar by campaign knows only the code's two, so letters in a campaign staff made count in the number and are in no segment. A tile shows if the organisation has any part of its section, whatever the person may open, so a new account sees tiles that link to pages that refuse them.

### REFACTOR007. Word tables that are cast, and lists kept only in SQL

This backs every part above, and is done last or a feature at a time, as it edits every feature's words.

- About 90 word tables are cast with `as Record<string, …>`, which doesn't ask for every key. `satisfies Record<Kind, string>` does. Confirmed: a new status, skip reason or house draws as "undefined" or as nothing.
- About 45 tables are a `Partial<Record<…>>`. Each is made whole with a written `null`, or keeps its `Partial` with the reason beside it.
- Some lists of values exist only in SQL, named in `UNLISTED` in `netlify/database/check-constraints.test.ts`.
- Each kind gets its check that fails on comparing it outside its module.

## Loose ends in the contracts that exist

Each of these is in a set that has its contract, and is left because it needs a migration, new words or a decision.

- **Erasure.**
  - A supporter's History doesn't show that they stopped texts or calls unless they gave no email, as the `supporter_activity` view joins opt-outs on the address a record was linked by.
  - `preference_links.address` holds an email or a number with no CHECK on a number's form.
  - A reply on a broadcast's copy that a merge of two supporters took from them is found only if it came from an address or number of theirs, as the merge doesn't keep whose the copy was.
  - An erased person comes back if a later bulk or paper upload has them, as erased emails aren't kept as erased numbers are (`whatsapp_erased`).
  - Someone with no supporter can't be erased from the staff pages: a person in the waiting room who was never let in, a sender of unmatched mail, an address with only preference links or opt-outs.
- **A send's outcome.**
  - An uncertain letter, copy or relay has no button to mark it sent or to send it again, and nothing clears "Unsure if your answer sent" once staff have checked.
  - Postmark's other account-level refusals (an invalid server, a stream that isn't there, an IP not authorised) are still taken as the email's own fault.
  - A 2xx from Postmark with no MessageID is taken as refused, though it may have gone.
- **Webhooks.**
  - An inbound email Postmark sends again is forwarded again to everyone.
  - A WhatsApp copy's "failed" status sent twice adds a second event, and a status for a text sent from the waiting room matches nothing and is dropped.
  - Luma's last retry comes seven minutes after the first send, and a timestamp over five minutes old is refused.
  - Postmark's and WhatsApp's webhooks take the organisation from the address they came to, so a second organisation's bounces wouldn't be found.
- **The parliaments.**
  - A devolved member who dies or retires stays "left office", as their lists don't say why.
  - Someone in two bodies has their website's domain change owner with each body's nightly import (`lib/politicians/imports.server.ts`).
  - The ControlAI imports' name matching keeps its own lists of houses and letters (`lib/server/outside-services/controlai-letter.ts`, `controlai-statement.ts`), and two queries are on the allowed list of `tests/checks/politician-houses.test.ts`.
  - A blocked address is headed "Letters to this MP" for anyone, and the public signatories list gives only an MP a role.
- **The scheduled jobs.**
  - Only the Luma import ever says "Incomplete", though the press survey, the sending and the Gmail reading can leave work over.
  - A job that runs monthly has to fail three months running before its health check goes bad.
  - AI Treaty Now's notifications are swept nightly, by its tidying, and its Tidying page names an audit log and mailing drafts it doesn't have.
  - A job's button at an address that doesn't serve the jobs' routes is fixed in the code and untried on the live site.
  - `ABOUT` in `app/(staff)/staff/_components/jobs/ImportJob.tsx` leaves two jobs out by name, where one table of functions of the organisation would hold all of them.

## Hits

- 2026-12-15: an audit found 26 bugs and 4 waiting to happen in code where a set of kinds has no contract, and doing five of its parts found about 20 more

# A form is defined in two places

Size: M. Kind: architecture.

## Problem

A form, such as a march's sign-up or a paper sign-up, is defined twice, and the two have to agree:

- its words are in code, in `FORMS` (`lib/supporters/forms.ts`);
- what a yes on it covers, email or texts, is its row of the `forms` table, which the consent rules read (`consent_answers`).

So a new form needs a change to the code and a migration, and a form two organisations use needs a row for each. A test exists only to check that the two lists match (`netlify/database/check-constraints.test.ts`).

An entry itself keeps one yes or no (`form_entries.contact_consent`). What it means is worked out from its form each time. A form whose question changes has to become a new form, as pauseai.info's letter form did (`web-form-before-box`), so that its old entries keep what they meant.

An upload of sign-ups is fitted into this as a form, though nobody filled one in. Import sign-ups has a kind for each, paper forms and a WhatsApp group, and each kind has its own code from reading the file to writing the rows (`lib/supporters/signup-uploads.server.ts`), its own form, and its own questions on the page. Bringing in a third sort of file, a list from elsewhere, means a third of each.

## Fix

Each entry keeps what its person answered: for email and for texts, a yes, a no or not asked. The `forms` table goes, and what a form's tick covers is written once, in code, beside its words. The consent rules read the entry.

Import sign-ups then needs no kinds. Staff say what a file's people agreed to, and that's written on each entry.

## Hits

- 2026-12-14: planning how to bring a second organisation's list of supporters in took most of a day, as each way of doing it met the two definitions, the rows for each organisation and the two kinds of upload
- 2026-12-18: a new form two organisations keep, planned as needing no change to the database, needed a migration for its two rows, which only the test that compares the lists says, ~15 min
- 2026-12-30: an open letter's form needed the same entry added to the form list, the dashboard's parts and colours, the migration, three lists in tests and the seed, each found by a failing test, ~15 min

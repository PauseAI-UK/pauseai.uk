# A march's names in the code carry its date

Size: S. Kind: small fix.

## Problem

A march's form, and its key in `MARCHES` (`lib/marches.ts`), are named by the month it was first planned for. Marches move, and the names don't move with them:

- London's march is on 13 March 2027, but its key is `uk-2027-04`, and its form and `bulkNotice` are `march-2027-04`.
- The March to Freeze AI is on 13 March 2027, but its form is `march-2027-02`.

Staff don't see these names: Supporters shows a form's `name` from `FORMS`. But whoever reads the code or the database is told the wrong date.

A form's name is stored in the database, in `form_entries.form`, which refers to its row of `forms`. So renaming one needs a migration, done in two steps so that a sign-up saved by the code still running during the deploy isn't refused.

## Fix

Rename them without a date, such as `march-london-2027` and `march-freeze-2027`, in a quiet moment, not while the marches are taking sign-ups:

1. First, a test that pins down what a yes on each form covers, read from `forms`.
2. One PR adds each new name's row to `forms`, copying the old row's columns exactly for its organisation. It moves the entries across, and switches the code to the new names. It leaves the old rows in place.
3. A second PR, once the first is live, moves any entries saved under the old names during the deploy, and deletes the old rows.

## Hits

- 2026-12-22: London's march moved from 10 April to 13 March 2027. Its page moved to a new address, but its form kept `march-2027-04`, as renaming it mid-sign-up wasn't worth the risk to its consent rows, ~20 min weighing it up

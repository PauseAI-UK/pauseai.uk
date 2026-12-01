# The accounts' forms say a refusal in place

Size: S. Kind: small fix.

## Problem

The rest of the staff pages' forms answer a refusal as a reason, which the form says under its button (`ResultForm`, `docs/code-structure.md`, "Errors"). The accounts' forms still redirect with `?notice=` for theirs (the last admin, an address not at pauseai.uk), which `AccountsNotice` says at the top of the page, away from the form that was refused.

## Fix

Have `app/(staff)/staff/_components/accounts/actions.ts` answer `refused(reason)` for a change that's refused, and its forms say it with their `says`, keeping the redirect for a change that's done, as the asks' forms do (`app/(staff)/staff/_components/asks/actions.ts`). Do it once each account's own page is on main, as it moves those forms.

## Hits

None yet.

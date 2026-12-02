# A draft's saves through useSave

Size: M. Kind: architecture.

## Problem

Every staff Server Action answers one shape, `FormResult` (`lib/form-result.ts`), or redirects, and anything in the browser that calls one goes through a `ResultForm` or `useSave` (`docs/code-structure.md`, "Errors"). A draft's own saves are the exception: `useDraftWriter` (`app/(staff)/staff/_components/mailings/DraftWriter.tsx`) calls `save`, `attach` and `detach` itself, with a catch of its own, as `useSave` can't do what they need:

- Each needs the one before it to have answered, as each sends the version the last made, and one sent at an older version is refused. `flush`, `underway` and `alongside` queue them. `useSave`'s `run` returns nothing to wait for.
- A failed save puts its changes back to go with the next one. `useSave` drops a call's arguments.
- An outdated page says nothing, a refusal is a conflict, a throw is a failure, and attach and detach each have words of their own. `useSave` has one `failed`.

## Fix

Give `useSave` a queue: each call waits for the last, and is handed its result, with a way to say which errors mean the page is outdated. Then move the draft's saves to it. A `run` that returns a promise would be refused wherever it's passed as an `onClick` (`no-misused-promises`), so the queue stays inside the hook, and `run` still returns nothing.

## Hits

None yet.

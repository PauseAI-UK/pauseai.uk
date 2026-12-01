# The staff lists reach what sends

Size: M. Kind: small fixes.

## Problem

A storyboard review pictures the flows that a branch's changed files reach through imports (`docs/testing.md`, "Which flows a review runs"). The supporters' and politicians' lists reach the sending layer (`lib/email/sending.server.ts`), so a change to how email goes out pictures their flows too: about 35 desktop flows reach it only through those lists and the supporter's and politician's pages (of 415, on 1 December 2026; `npm run reach` lists the files that reach most).

They reach it through the Server Actions they pass to their components, more than through what loads them:

- The politicians list imports its picking actions (`pickPolitician`, `pickFound`, `pickMany`, `pasteNames`, `untickAll`, `newMailing`, `deleteMailingDraft`) from `app/(staff)/staff/_components/mailings/actions.ts`, which holds every mailing action, among them those that answer replies (`lib/mailings/replies.server.ts`). The picking actions call `lib/mailings/drafts.server.ts`, which also sends test copies through `lib/mailings/channels.server.ts`. `lib/mailings/pages.server.ts` reaches the channels too, for one flag (`sends`).
- The supporters list imports `keepFilterForBroadcast` and `newBroadcast` from `app/(staff)/staff/_components/broadcasts/actions.ts`, which holds every broadcast action, among them those that answer replies (`lib/broadcasts/answers.server.ts`). Its loader, `lib/broadcasts/supporter-pages.server.ts`, and the broadcasts' pages (`lib/broadcasts/pages.server.ts`) read `lib/broadcasts/drafts.server.ts`, which reads drafts and also tells staff about them and sends.

## Fix

1. Give the lists' picking actions a file of their own in each feature's `_components/`, apart from the actions that send or answer.
2. Split what reads and picks a mailing's draft from what sends its test copy, in `lib/mailings/drafts.server.ts`, and what reads a broadcast's draft from what tells staff and sends, in `lib/broadcasts/drafts.server.ts`.
3. Let the mailings page know the email channel sends mailings without importing the channels.

## Hits

None yet.

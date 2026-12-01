# A new march in one place

Size: S. Kind: architecture.

## Problem

Adding the next march takes the same edit in several places, because what's particular to a march is kept apart:

- its form's row of `forms`, in a migration, and its entry in `FORMS` (`lib/supporters/forms.ts`);
- `MARCH_EVENT_ID` and `MARCH_FORM` in `lib/events/march.server.ts`;
- its facts in `lib/content/march.ts`, a page folder, the link preview's pictures and `scripts/march-preview.mjs`;
- the docs that name the form or the page's address.

## Fix

Keep the marches as rows of one list in `lib/content/march.ts`, each with its form, Luma event and page, and make the rest from it: the page (one route with the march's slug), the preview script's address and folder. The form's row and its words stay where every form's are.

## Hits

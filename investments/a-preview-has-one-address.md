# A deploy preview has one address for every organisation

Size: S. Kind: architecture.

## Problem

On the live site each organisation has its own address, and so has a build on fixture data, where the storyboard follows an emailed link to it. A deploy preview has one address for all of them, with each organisation's public pages but the first's under its folder (`/safeai-us`). A link in an email from a preview is to the preview's address without the folder (`addressOn()`), so one for Safe AI Alliance US opens PauseAI UK's page. And a preview has no staff pages but PauseAI UK's.

## Fix

Build a preview's link for an organisation that isn't the first under its folder, where its pages are. Its staff pages and the API's routes aren't under the folder, so a link to one of those would need the folder to serve them too.

## Hits

- 2026-12-17: found while giving a fixture build an address for each organisation, after every email from a Server Action at Safe AI Alliance US had linked to PauseAI UK's address

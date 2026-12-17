# A test build can't tell one organisation's address from another's

Size: M. Kind: architecture.

## Problem

On the live site each organisation has its own address, and a link in an email goes to it. A fixture build, which the storyboard and `npm run serve` use, has one address for every organisation: which organisation answers a request is said by a header (`FIXTURE_HOST_HEADER`), and every link is to the build's one address (`addressOn()`). So a link to the wrong organisation looks the same as a right one, and a flow that follows it is answered as whichever organisation the header says. A deploy preview is the same, and there an email's link for an organisation that isn't the default goes to the default's page, as its own pages are under its folder.

The unit tests can stub the live site's addresses, but only the real framework shows what a request knows in a page, a Server Action or a route.

## Fix

Tell a fixture build each organisation's own address, as the live site has, such as a port or a host name each, in place of the header. The storyboard then visits each organisation at its address, checks where an emailed link points, and follows it with nothing saying which organisation answers. On a deploy preview, build a link for an organisation that isn't the default under its folder, where its pages are.

## Hits

- 2026-12-17: every email sent from a Server Action at Safe AI Alliance US linked to PauseAI UK's address, for a week, and no flow could see it; found by reading a test email, ~3 hours

# A test's request that no fixture answers goes to the internet

Size: S. Kind: operations.

## Problem

`tests/fixtures/msw.ts` says a request with no fixture fails the test, "so no test can reach a real API by accident", and `tests/vitest.setup.node.ts` starts MSW with `onUnhandledFrame: "error"`. It doesn't hold. The one handler matches every request and answers `undefined` for one no fake knows, and that request is then made for real: a `fetch()` in a node test to an address with no fixture gets the internet's own answer, or the network's own error. So a test with a wrong or missing handler can call a live service, our own site among them, with whatever the test sends.

## Fix

Have the handler in `tests/fixtures/msw.ts` answer a request no fake knows with a network error (`HttpResponse.error()`), or throw, naming the address, and add a test that a request to an address with no fixture never leaves the process. Then run every node test once, as one that has been reaching the internet unnoticed will now fail.

## Hits

- 2026-12-15: a new test with no handler for one address got a real page back from the internet rather than a failure, ~15 min to see why
- 2026-12-18: `geonames.server.test.ts` asked for a country the fake had no file for, which went to GeoNames itself, and failed a local CI run when the machine's name lookups briefly stopped answering, ~15 min

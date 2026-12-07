# A flow's request to the fixture server is reset

Size: S. Kind: small fix.

## Problem

Now and then, on a busy machine, a flow's `page.request` call fails with `read ECONNRESET`, and passes when run again. The likely cause is Playwright's request client reusing a kept-alive connection just as the server closes it. The client keeps idle connections for as long as its flow lasts (`http.Agent({ keepAlive: true })`, with no idle timeout). The fixture server now keeps them for ten minutes (`--keepAliveTimeout`, `scripts/serve-fixture.mjs`), so the client should always close first. This isn't confirmed: a script in `tmp/` that ran Playwright's request client against a server closing idle connections at 200ms, with the client busy past that moment, never saw a reset.

## Fix

At the next reset, check the server was started with the longer keep-alive, and read the `[WebServer]` lines around the failure (`scripts/record-requests.mjs` logs each connection that fails). If resets have stopped after a few weeks of gates and CI runs, delete this file.

## Hits

- 2026-11-17: "A supporter's page" (desktop) failed in the gate with ECONNRESET, and passed five times alone, ~20 min
- 2026-12-01: "An MP signs" (desktop) failed in CI's storyboard with `apiRequestContext.call: read ECONNRESET` on a branch that changes nothing it reaches, and passed on a rerun of the job, ~15 min
- 2026-12-03: "WhatsApp approves new words" (desktop) failed in a local gate, its `postWhatsAppWebhook` reset, on a branch that changes nothing it reaches, ~10 min

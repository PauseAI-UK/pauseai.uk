# A flow's request to the fixture server is reset

Size: S. Kind: small fix.

## Problem

A storyboard flow's `page.request.get` failed with `read ECONNRESET`, with
nothing in the server's log: "A supporter's page" (desktop), fetching
`/staff/supporters/download?format=vcf`, in a full gate on a busy machine. It
passed in five runs alone straight after. The route doesn't stream, so a
response broken partway is unlikely. A request sent on a kept-alive socket
just as the server closes it would do this (Node closes idle ones after 5
seconds, and `next start` keeps that unless given `--keepAliveTimeout`), but
a script timing Playwright's request client across that edge, 21 times, saw
no reset; nor did 500 requests, 20 at once, each after an idle gap within 5ms
either side of a server's 200ms keep-alive timeout. So the keep-alive race is
unlikely to be it.

## Fix

Find what resets it first. The fixture server now logs each connection that
fails, with the machine's load (`scripts/record-requests.mjs`): at the next
reset, read the `[WebServer]` lines around it. If there are none, the server
never saw the connection fail, which points at the client or the machine.

## Hits

- 2026-11-17: "A supporter's page" (desktop) failed in the gate with ECONNRESET, and passed five times alone, ~20 min
- 2026-12-01: "An MP signs" (desktop) failed in CI's storyboard with `apiRequestContext.call: read ECONNRESET` on a branch that changes nothing it reaches, and passed on a rerun of the job, ~15 min
- 2026-12-03: "WhatsApp approves new words" (desktop) failed in a local gate, its `postWhatsAppWebhook` reset, on a branch that changes nothing it reaches. The server's log had 24 "A connection to the fixture server failed" lines over the run (23 ECONNRESET, 1 EPIPE, load 10 on 14 cores), none naming which request, so it can't tell the failing one from those of pages closed mid-load, ~10 min

// The problems of the Turnstile binding (./turnstile.server.ts).
// Its feature is "server", as lib/server/copy.ts's is, so each code starts "server.".
// No job reports these: each is kept as an error (lib/oversight/errors-seen.server.ts), on the errors page and
// emailed to staff. Each says what the person saw, if anything.
import { defineProblems } from "@/lib/problems";

export const turnstileProblems = defineProblems("server", {
  // A visitor is told the spam check can't be reached.
  turnstileDown: "Turnstile couldn't be reached",
  // A visitor is told the spam check isn't available.
  turnstileUnset: "TURNSTILE_SECRET_KEY isn't set",
  // A visitor is told the spam check is set up wrongly.
  turnstileTestKey: "TURNSTILE_SECRET_KEY is a Cloudflare test key, refused outside development",
});

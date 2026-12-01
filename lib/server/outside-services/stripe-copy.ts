// The problems of the Stripe binding (./stripe.server.ts).
// Its feature is "server", as lib/server/copy.ts's is, so each code starts "server.".
// No job reports these: each is kept as an error (lib/oversight/errors-seen.server.ts), on the errors page and
// emailed to staff. Each says what the person saw, if anything.
import { defineProblems } from "@/lib/problems";

export const stripeProblems = defineProblems("server", {
  // The donate page shows an empty wall of thanks.
  stripeDown: "Stripe couldn't be queried, so the wall of thanks is empty",
});
